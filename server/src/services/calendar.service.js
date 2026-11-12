import crypto from 'node:crypto';
import { CalendarConnection } from '../models/CalendarConnection.js';
import { Schedule } from '../models/Schedule.js';
import { ForbiddenError, NotFoundError, BadRequestError } from '../utils/errors.js';
import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';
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

function redirectUri() {
  return process.env.CALENDAR_OAUTH_REDIRECT_URI ?? `${process.env.SERVER_URL ?? 'http://localhost:4000'}/api/calendar/oauth/callback`;
}

export function startOAuth(provider, actor) {
  assertStudent(actor);
  const config = providerConfig[provider];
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
  if (!userId || Date.now() - Number(issuedAt) > 10 * 60 * 1000) throw new BadRequestError('The calendar authorization expired. Please try again.');
  return userId;
}

// The id_token arrives straight from Google's token endpoint over TLS, so its payload can be read without re-verifying.
function emailFromIdToken(idToken) {
  try { return JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8')).email ?? undefined; }
  catch { return undefined; }
}

export async function completeOAuth({ provider, code, state }) {
  const user = userFromState(state);
  const config = providerConfig[provider];
  if (!config) throw new BadRequestError('That calendar provider is not supported.');
  const response = await fetch(config.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: config.clientId(), client_secret: config.clientSecret(),
      redirect_uri: redirectUri(), grant_type: 'authorization_code' }),
  });
  const token = await response.json();
  if (!response.ok || !token.access_token) throw new BadRequestError('The calendar provider did not authorize the connection.');
  await CalendarConnection.findOneAndUpdate(
    { user, provider },
    { user, provider, accessToken: encrypt(token.access_token), refreshToken: token.refresh_token ? encrypt(token.refresh_token) : undefined,
      tokenExpiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null, scopes: config.scope.split(' '), accountEmail: emailFromIdToken(token.id_token), status: 'connected', lastSyncError: null },
    { upsert: true, new: true, runValidators: true },
  );
  return { user };
}

function calendarConfigured(provider) {
  const config = providerConfig[provider];
  return Boolean(config?.clientId() && config.clientSecret());
}

// What the student's calendar page shows: whether sign-in is available, the link and the last sync.
export async function getCalendarStatus(actor) {
  assertStudent(actor);
  const connection = await CalendarConnection.findOne({ user: actor.id, provider: 'google' })
    .select('status accountEmail lastSyncedAt lastSyncError syncedEvents').lean();
  return {
    provider: 'google',
    available: calendarConfigured('google'),
    connected: connection?.status === 'connected',
    status: connection?.status ?? null,
    accountEmail: connection?.accountEmail ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    lastSyncError: connection?.lastSyncError ?? null,
    syncedEvents: connection?.syncedEvents?.length ?? 0,
  };
}

// Google access tokens last about an hour: renew with the refresh token instead of failing the sync.
async function freshAccessToken(connection) {
  const stillValid = connection.tokenExpiresAt && connection.tokenExpiresAt.getTime() - Date.now() > 60 * 1000;
  if (stillValid || !connection.tokenExpiresAt) return decrypt(connection.accessToken);
  const config = providerConfig[connection.provider];
  if (!connection.refreshToken) {
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { status: 'error', lastSyncError: 'Calendar access expired. Reconnect your calendar.' } });
    throw new BadRequestError('Your calendar access expired. Reconnect your calendar and try again.');
  }
  const response = await fetch(config.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId(), client_secret: config.clientSecret(),
      refresh_token: decrypt(connection.refreshToken), grant_type: 'refresh_token' }),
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

// A re-sync replaces the events of the previous one, so the calendar never shows a class twice.
async function removeEvent(accessToken, eventId) {
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } });
  // 404 and 410 mean the student already deleted it themselves.
  if (!response.ok && ![404, 410].includes(response.status)) {
    throw new BadRequestError('The calendar provider could not replace the earlier events. Try again.');
  }
}

function datesBetween(start, end) {
  const dates = [];
  for (let date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) dates.push(new Date(date));
  return dates;
}
const dayIndex = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const localDate = (date) => date.toISOString().slice(0, 10);
const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`;

async function providerCreate(accessToken, event) {
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(event),
  });
  const data = await response.json();
  if (!response.ok || !data.id) throw new BadRequestError('The calendar provider rejected an event. Reconnect and try again.');
  return data.id;
}

export async function syncCalendar(actor) {
  assertStudent(actor);
  const connection = await CalendarConnection.findOne({ user: actor.id, provider: 'google', status: 'connected' })
    .select('+accessToken +refreshToken').lean();
  if (!connection) throw new NotFoundError('Connect a calendar before syncing your schedule.');
  const term = await findCurrentTerm();
  const schedule = term && await Schedule.findOne({ student: actor.id, term: term._id, processedAt: { $ne: null } }).lean();
  if (!term || !schedule) throw new BadRequestError('Only a processed schedule can be synchronized.');
  const entries = await resolveScheduleEntries(schedule.entries, await loadOfferings(schedule.entries));
  const accessToken = await freshAccessToken(connection);

  // Earlier events go first; whatever is removed is forgotten right away so a failure cannot leave stale ids.
  const remaining = [...(connection.syncedEvents ?? [])];
  while (remaining.length) {
    await removeEvent(accessToken, remaining[0].providerEventId);
    remaining.shift();
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { syncedEvents: remaining } });
  }

  const syncedEvents = [];
  try {
    for (const course of entries.courses) for (const group of course.groups) for (const session of group.sessions) {
      const firstDate = datesBetween(term.teachingStartDate, term.teachingEndDate)
        .find((date) => date.getUTCDay() === dayIndex[session.day]);
      if (!firstDate) continue;
      const start = `${localDate(firstDate)}T${hhmm(session.startMinute)}`;
      const end = `${localDate(firstDate)}T${hhmm(session.endMinute)}`;
      const until = `${localDate(term.teachingEndDate).replaceAll('-', '')}T235959Z`;
      const eventId = await providerCreate(accessToken, { summary: `${course.code} - ${course.name}`,
        description: `${group.type} | ${course.code} - ${course.name}${course.instructors.length ? ` | Instructor: ${course.instructors.join(', ')}` : ''}`,
        location: session.room, recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${until}`],
        start: { dateTime: start, timeZone: UNIVERSITY_TIMEZONE }, end: { dateTime: end, timeZone: UNIVERSITY_TIMEZONE } });
      syncedEvents.push({ offering: course.offering, slot: group.id, providerEventId: eventId });
    }
  } catch (error) {
    // Keep the events that were created so the next sync replaces them instead of duplicating them.
    await CalendarConnection.updateOne({ _id: connection._id }, { $set: { syncedEvents, lastSyncError: error.message } });
    throw error;
  }
  await CalendarConnection.updateOne({ _id: connection._id }, { $set: { syncedEvents, lastSyncedAt: new Date(), lastSyncError: null } });
  return { provider: connection.provider, syncedEvents: syncedEvents.length, lastSyncedAt: new Date() };
}

// Disconnecting removes the events this app added (best effort: the student may already have deleted
// them or revoked access), revokes the Google token, then forgets the connection.
export async function disconnectCalendar(actor) {
  assertStudent(actor);
  const connection = await CalendarConnection.findOne({ user: actor.id, provider: 'google' })
    .select('+accessToken +refreshToken').lean();
  if (!connection) return { disconnected: true };
  try {
    const accessToken = await freshAccessToken(connection);
    for (const event of connection.syncedEvents ?? []) await removeEvent(accessToken, event.providerEventId).catch(() => {});
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, { method: 'POST' }).catch(() => {});
  } catch { /* access already expired or revoked: nothing more to clean up remotely */ }
  await CalendarConnection.deleteOne({ _id: connection._id });
  return { disconnected: true };
}
