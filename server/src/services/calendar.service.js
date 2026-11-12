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
    scope: 'https://www.googleapis.com/auth/calendar.events',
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
      tokenExpiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null, scopes: [config.scope], status: 'connected', lastSyncError: null },
    { upsert: true, new: true, runValidators: true },
  );
  return { user };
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
  const connection = await CalendarConnection.findOne({ user: actor.id, provider: 'google', status: 'connected' }).select('+accessToken').lean();
  if (!connection) throw new NotFoundError('Connect a calendar before syncing your schedule.');
  const term = await findCurrentTerm();
  const schedule = term && await Schedule.findOne({ student: actor.id, term: term._id, processedAt: { $ne: null } }).lean();
  if (!term || !schedule) throw new BadRequestError('Only a processed schedule can be synchronized.');
  const entries = await resolveScheduleEntries(schedule.entries, await loadOfferings(schedule.entries));
  const accessToken = decrypt(connection.accessToken);
  const syncedEvents = [];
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
  await CalendarConnection.updateOne({ _id: connection._id }, { $set: { syncedEvents, lastSyncedAt: new Date(), lastSyncError: null } });
  return { provider: connection.provider, syncedEvents: syncedEvents.length, lastSyncedAt: new Date() };
}
