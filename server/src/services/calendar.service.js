import crypto from 'node:crypto';
import { CalendarConnection } from '../models/CalendarConnection.js';
import { Schedule } from '../models/Schedule.js';
import { ForbiddenError, NotFoundError, BadRequestError, ConflictError } from '../utils/errors.js';
import { buildCalendarEvents, calendarTermBounds, newProviderEventId, removeCalendarEvent, saveCalendarEvent } from './calendarEvents.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';

const algorithm = 'aes-256-gcm';
const key = () => crypto.createHash('sha256').update(process.env.JWT_SECRET ?? 'development-calendar-key').digest();
const encrypt = (value) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(algorithm, key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
};
const decrypt = (value) => {
  const [iv, tag, encrypted] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = crypto.createDecipheriv(algorithm, key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
};

const providerConfig = {
  google: {
    authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    clientId: () => process.env.GOOGLE_CALENDAR_CLIENT_ID,
    clientSecret: () => process.env.GOOGLE_CALENDAR_CLIENT_SECRET,
    scope: 'https://www.googleapis.com/auth/calendar.events openid email',
  },
};

function assertStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only students can connect a personal calendar.');
}

function assertCalendarParticipant(actor) {
  if (!['student', 'advisor'].includes(actor?.role)) throw new ForbiddenError('A student or advisor account is required.');
}

function redirectUri() {
  return process.env.CALENDAR_OAUTH_REDIRECT_URI ?? `${process.env.SERVER_URL ?? 'http://localhost:4000'}/api/calendar/oauth/google/callback`;
}

export function startOAuth(provider, actor) {
  assertCalendarParticipant(actor);
  const config = provider === 'google' ? providerConfig.google : null;
  if (!config?.clientId() || !config.clientSecret()) throw new BadRequestError('Calendar OAuth is not configured for this provider.');
  const payload = `${actor.id}.${Date.now()}`;
  const signature = crypto.createHmac('sha256', key()).update(payload).digest('base64url');
  const state = `${Buffer.from(payload).toString('base64url')}.${signature}`;
  const params = new URLSearchParams({
    client_id: config.clientId(), redirect_uri: redirectUri(), response_type: 'code',
    scope: config.scope, access_type: 'offline', prompt: 'consent', state,
  });
  return `${config.authorization}?${params}`;
}

function userFromState(state) {
  const [encoded, signature] = String(state ?? '').split('.');
  const payload = Buffer.from(encoded ?? '', 'base64url').toString('utf8');
  const expected = crypto.createHmac('sha256', key()).update(payload).digest('base64url');
  if (!encoded || !signature || signature.length !== expected.length
    || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    throw new BadRequestError('The calendar authorization expired or is invalid.');
  }
  const [userId, issuedAt] = payload.split('.');
  const age = Date.now() - Number(issuedAt);
  if (!userId || !Number.isFinite(age) || age < 0 || age > 10 * 60 * 1000) throw new BadRequestError('The calendar authorization expired. Please try again.');
  return userId;
}

// The id_token arrives straight from Google's token endpoint over TLS, so its payload can be read without re-verifying.
function accountFromIdToken(idToken) {
  try { return JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8')); }
  catch { return {}; }
}

export async function completeOAuth({ provider, code, state }, actor) {
  assertCalendarParticipant(actor);
  const user = userFromState(state);
  if (user !== String(actor.id)) throw new ForbiddenError('Connect Google Calendar from your own signed-in session.');
  if (typeof code !== 'string' || !code) throw new BadRequestError('Google Calendar authorization was not completed.');
  const config = provider === 'google' ? providerConfig.google : null;
  if (!config) throw new BadRequestError('That calendar provider is not supported.');
  const response = await fetch(config.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ code, client_id: config.clientId(), client_secret: config.clientSecret(),
      redirect_uri: redirectUri(), grant_type: 'authorization_code' }),
  });
  const token = await response.json();
  if (!response.ok || !token.access_token) throw new BadRequestError('The calendar provider did not authorize the connection.');
  const account = accountFromIdToken(token.id_token);
  if (!account?.sub) throw new BadRequestError('Google did not identify the connected account. Try connecting again.');
  const existing = await CalendarConnection.findOne({ user, provider })
    .select('+googleAccountId').lean();
  const sameAccount = existing?.googleAccountId
    ? existing.googleAccountId === account.sub
    : Boolean(account.email && existing?.accountEmail === account.email.toLowerCase());
  if (existing?.syncedEvents?.length && !sameAccount) {
    throw new ConflictError('Disconnect the previous Google account before switching accounts.');
  }
  const fields = {
    accessToken: encrypt(token.access_token), googleAccountId: account.sub, accountEmail: account.email,
    tokenExpiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
    scopes: config.scope.split(' '), status: 'connected', lastSyncError: null,
  };
  if (token.refresh_token) fields.refreshToken = encrypt(token.refresh_token);
  if (existing) {
    const updated = await CalendarConnection.updateOne({ _id: existing._id, ...leaseAvailable(),
      updatedAt: existing.updatedAt }, { $set: fields,
      ...(!sameAccount && !token.refresh_token && { $unset: { refreshToken: 1 } }) });
    if (!updated.matchedCount) throw new ConflictError('The calendar connection changed. Try connecting again.');
  } else {
    await CalendarConnection.create({ user, provider, ...fields });
  }
  return { user };
}

function calendarConfigured(provider) {
  const config = provider === 'google' ? providerConfig.google : null;
  return Boolean(config?.clientId() && config.clientSecret());
}

// What the student's calendar page shows: whether sign-in is available, the link and the last sync.
export async function getCalendarStatus(actor) {
  assertCalendarParticipant(actor);
  const connection = await CalendarConnection.findOne({ user: actor.id, provider: 'google' })
    .select('status accountEmail lastSyncedAt lastSyncError syncedEvents').lean();
  const { term, schedule } = actor.role === 'student' ? await processedScheduleFor(actor.id) : {};
  return {
    provider: 'google',
    term: calendarTermBounds(term),
    canSync: Boolean(schedule),
    available: calendarConfigured('google'),
    connected: connection?.status === 'connected',
    status: connection?.status ?? null,
    accountEmail: connection?.accountEmail ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    lastSyncError: connection?.lastSyncError ?? null,
    syncedEvents: connection?.syncedEvents?.filter((item) => !item.pending).length ?? 0,
  };
}

const RECONNECT_MESSAGE = 'Your Google Calendar link can no longer be read. Reconnect your calendar and try again.';

// A token encrypted under a different key (e.g. another server's JWT_SECRET on a shared database)
// cannot be read: mark the link broken so the page offers Reconnect instead of failing with a 500.
async function readToken(connection, field) {
  try { return decrypt(connection[field]); }
  catch {
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { status: 'error', lastSyncError: RECONNECT_MESSAGE } });
    throw new BadRequestError(RECONNECT_MESSAGE);
  }
}

// Google access tokens last about an hour: renew with the refresh token instead of failing the sync.
export async function freshAccessToken(connection) {
  const stillValid = connection.tokenExpiresAt && connection.tokenExpiresAt.getTime() - Date.now() > 60 * 1000;
  if (stillValid || !connection.tokenExpiresAt) return readToken(connection, 'accessToken');
  const config = providerConfig[connection.provider];
  if (!connection.refreshToken) {
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { status: 'error', lastSyncError: 'Calendar access expired. Reconnect your calendar.' } });
    throw new BadRequestError('Your calendar access expired. Reconnect your calendar and try again.');
  }
  const response = await fetch(config.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ client_id: config.clientId(), client_secret: config.clientSecret(),
      refresh_token: await readToken(connection, 'refreshToken'), grant_type: 'refresh_token' }),
  });
  const token = await response.json().catch(() => ({}));
  if (!response.ok || !token.access_token) {
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { status: 'revoked', lastSyncError: 'Calendar access was revoked. Reconnect your calendar.' } });
    throw new BadRequestError('Calendar access was revoked. Reconnect your calendar and try again.');
  }
  await CalendarConnection.updateOne({ _id: connection._id }, { $set: {
    accessToken: encrypt(token.access_token), tokenExpiresAt: new Date(Date.now() + (token.expires_in ?? 3600) * 1000) } });
  return token.access_token;
}

const leaseDurationMs = 2 * 60 * 1000;
const leaseAvailable = () => ({ $or: [
  { syncLeaseUntil: { $exists: false } }, { syncLeaseUntil: { $lte: new Date() } },
] });
const leaseEnd = () => new Date(Date.now() + leaseDurationMs);

async function processedScheduleFor(student) {
  const term = await findCurrentTerm();
  const schedule = term && await Schedule.findOne({
    student, term: term._id, processedAt: { $type: 'date' },
  }).lean();
  return { term, schedule };
}

async function lockConnection(actor, { connectedOnly = false } = {}) {
  const filter = { user: actor.id, provider: 'google', ...(connectedOnly && { status: 'connected' }) };
  const leaseId = crypto.randomUUID();
  const connection = await CalendarConnection.findOneAndUpdate({ ...filter, ...leaseAvailable() },
    { $set: { syncLeaseId: leaseId, syncLeaseUntil: leaseEnd() } }, { new: true })
    .select('+accessToken +refreshToken').lean();
  if (!connection && await CalendarConnection.exists(filter)) {
    throw new ConflictError('A calendar operation is already in progress. Try again in a moment.');
  }
  return connection ? { connection, lock: { _id: connection._id, syncLeaseId: leaseId } } : null;
}

function releaseConnection(lock) {
  return CalendarConnection.updateOne(lock, { $unset: { syncLeaseId: 1, syncLeaseUntil: 1 } });
}

export async function syncCalendar(actor) {
  assertStudent(actor);
  const locked = await lockConnection(actor, { connectedOnly: true });
  if (!locked) throw new NotFoundError('Connect a calendar before syncing your schedule.');
  const { connection, lock } = locked;
  const tracked = [...(connection.syncedEvents ?? [])];

  async function saveProgress(fields = {}) {
    const result = await CalendarConnection.updateOne(lock,
      { $set: { syncedEvents: tracked, syncLeaseUntil: leaseEnd(), ...fields } });
    if (!result.matchedCount) throw new ConflictError('The calendar connection changed. Try syncing again.');
  }

  try {
    const { term, schedule } = await processedScheduleFor(actor.id);
    if (!term || !schedule) throw new BadRequestError('Only your processed schedule can be synchronized.');
    const entries = await resolveScheduleEntries(schedule.entries, await loadOfferings(schedule.entries));
    const events = buildCalendarEvents(term, entries.courses, String(connection._id));
    if (!events.size) throw new BadRequestError('Your processed schedule has no weekly meetings within the academic term.');

    const accessToken = await freshAccessToken(connection);
    await saveProgress();
    // Remove obsolete and legacy IDs before creating their replacements.
    for (let index = tracked.length - 1; index >= 0; index--) {
      if (events.has(tracked[index].sessionKey)) continue;
      await removeCalendarEvent(accessToken, tracked[index], String(connection._id));
      tracked.splice(index, 1);
      await saveProgress();
    }
    for (const [sessionKey, { offering, slot, event }] of events) {
      let item = tracked.find((candidate) => candidate.sessionKey === sessionKey);
      if (!item) {
        item = { offering, slot, sessionKey, pending: true, providerEventId: newProviderEventId() };
        tracked.push(item);
      }
      // Save the ID before contacting Google so retries can recover a lost insert response.
      await saveProgress();
      if (!await saveCalendarEvent(accessToken, item.providerEventId, event)) {
        item.pending = true;
        item.providerEventId = newProviderEventId();
        await saveProgress();
        if (!await saveCalendarEvent(accessToken, item.providerEventId, event)) {
          throw new ConflictError('A Google Calendar event changed during sync. Try again.');
        }
      }
      item.pending = false;
    }
    const lastSyncedAt = new Date();
    await saveProgress({ lastSyncedAt, lastSyncError: null });
    return { provider: connection.provider, syncedEvents: tracked.length, lastSyncedAt, term: calendarTermBounds(term) };
  } catch (error) {
    await CalendarConnection.updateOne(lock, { $set: {
      lastSyncError: error instanceof BadRequestError || error instanceof ConflictError
        ? error.message : 'Calendar sync did not complete. Try again.',
    } });
    throw error;
  } finally {
    await releaseConnection(lock);
  }
}

// Deletes every event an earlier sync added (only events this connection owns; see removeCalendarEvent).
// Each removed id is forgotten right away, so a failure part-way keeps exactly the ids still in the
// calendar and a retry finishes the job. Returns how many confirmed (non-pending) events were removed.
async function removeTrackedEvents(connection, lock, accessToken) {
  const remaining = [...(connection.syncedEvents ?? [])];
  let removed = 0;
  while (remaining.length) {
    const [item] = remaining;
    await removeCalendarEvent(accessToken, item, String(connection._id));
    remaining.shift();
    if (!item.pending) removed += 1;
    const saved = await CalendarConnection.updateOne(lock, { $set: { syncedEvents: remaining, syncLeaseUntil: leaseEnd() } });
    if (!saved.matchedCount) throw new ConflictError('The calendar connection changed. Try again.');
  }
  return removed;
}

// Removes the class events this app added while keeping the calendar connected.
export async function unsyncCalendar(actor) {
  assertStudent(actor);
  const locked = await lockConnection(actor, { connectedOnly: true });
  if (!locked) throw new NotFoundError('Connect a calendar before removing synced events.');
  const { connection, lock } = locked;
  try {
    const accessToken = await freshAccessToken(connection);
    const eventsRemoved = await removeTrackedEvents(connection, lock, accessToken);
    await CalendarConnection.updateOne(lock, { $set: { lastSyncedAt: null, lastSyncError: null } });
    return { eventsRemoved };
  } finally {
    await releaseConnection(lock);
  }
}

// Disconnecting first deletes the events this app added, then revokes the Google token and forgets the
// connection. If Google refuses a delete, the connection stays so the student can retry. If access is
// already lost (revoked, or a token this server cannot read) the events cannot be reached any more:
// the connection is still removed and the response says how many were left behind.
export async function disconnectCalendar(actor) {
  assertCalendarParticipant(actor);
  const locked = await lockConnection(actor);
  if (!locked) return { disconnected: true, eventsRemoved: 0, eventsLeft: 0 };
  const { connection, lock } = locked;
  let accessToken;
  try { accessToken = await freshAccessToken(connection); }
  catch {
    await CalendarConnection.deleteOne(lock);
    return { disconnected: true, eventsRemoved: 0,
      eventsLeft: connection.syncedEvents?.filter((item) => !item.pending).length ?? 0 };
  }
  try {
    const eventsRemoved = await removeTrackedEvents(connection, lock, accessToken);
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, { method: 'POST' }).catch(() => {});
    await CalendarConnection.deleteOne(lock);
    return { disconnected: true, eventsRemoved, eventsLeft: 0 };
  } catch (error) {
    await releaseConnection(lock);
    throw error;
  }
}
