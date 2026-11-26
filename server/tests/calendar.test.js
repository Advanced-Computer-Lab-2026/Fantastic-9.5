import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CalendarConnection } from '../src/models/CalendarConnection.js';
import { completeOAuth, getCalendarStatus, startOAuth } from '../src/services/calendar.service.js';

const userId = '640000000000000000000001';
const envKeys = [
  'JWT_SECRET',
  'GOOGLE_CALENDAR_CLIENT_ID',
  'GOOGLE_CALENDAR_CLIENT_SECRET',
  'CALENDAR_OAUTH_REDIRECT_URI',
];

function query(value) {
  const chain = { select: () => chain, lean: async () => value };
  return chain;
}

test('US 116 Google Calendar OAuth connection is verifiable without contacting Google', async (t) => {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, {
    JWT_SECRET: 'calendar-test-only-secret',
    GOOGLE_CALENDAR_CLIENT_ID: 'test-client-id',
    GOOGLE_CALENDAR_CLIENT_SECRET: 'test-client-secret',
    CALENDAR_OAUTH_REDIRECT_URI: 'http://localhost:4000/api/calendar/oauth/google/callback',
  });

  const authorization = new URL(startOAuth('google', { id: userId, role: 'student' }));
  assert.equal(authorization.origin, 'https://accounts.google.com');
  assert.equal(authorization.searchParams.get('client_id'), 'test-client-id');
  assert.equal(authorization.searchParams.get('redirect_uri'), process.env.CALENDAR_OAUTH_REDIRECT_URI);
  assert.match(authorization.searchParams.get('scope'), /calendar\.events/);
  assert.doesNotMatch(authorization.searchParams.get('scope'), /calendar\.readonly/);
  const state = authorization.searchParams.get('state');

  const tokenBody = {
    access_token: 'provider-access-token',
    refresh_token: 'provider-refresh-token',
    expires_in: 3600,
    id_token: `header.${Buffer.from(JSON.stringify({ email: 'student@example.com' })).toString('base64url')}.signature`,
  };
  let saved;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://oauth2.googleapis.com/token');
    assert.equal(options.method, 'POST');
    const form = new URLSearchParams(options.body);
    assert.equal(form.get('client_secret'), process.env.GOOGLE_CALENDAR_CLIENT_SECRET);
    return Response.json(tokenBody);
  });
  t.mock.method(CalendarConnection, 'findOneAndUpdate', async (filter, update, options) => {
    saved = { filter, update, options };
    return update;
  });

  assert.deepEqual(await completeOAuth({ provider: 'google', code: 'test-code', state }), { user: userId });
  assert.deepEqual(saved.filter, { user: userId, provider: 'google' });
  assert.equal(saved.update.status, 'connected');
  assert.equal(saved.update.accountEmail, 'student@example.com');
  assert.notEqual(saved.update.accessToken, tokenBody.access_token);
  assert.notEqual(saved.update.refreshToken, tokenBody.refresh_token);
  assert.equal(saved.options.upsert, true);

  t.mock.method(CalendarConnection, 'findOne', () => query({
    status: 'connected',
    accountEmail: 'student@example.com',
    lastSyncedAt: new Date('2026-11-20T10:00:00Z'),
    lastSyncError: null,
    syncedEvents: [{ providerEventId: 'event-1' }],
  }));
  assert.deepEqual(await getCalendarStatus({ id: userId, role: 'student' }), {
    provider: 'google',
    available: true,
    connected: true,
    status: 'connected',
    accountEmail: 'student@example.com',
    lastSyncedAt: new Date('2026-11-20T10:00:00Z'),
    lastSyncError: null,
    syncedEvents: 1,
  });
  await assert.rejects(
    () => completeOAuth({ provider: 'google', code: 'test-code', state: `${state}tampered` }),
    /authorization expired or is invalid/,
  );
});

test('US 116 reports unavailable when local Google OAuth settings are absent', async (t) => {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  for (const key of envKeys.slice(1)) delete process.env[key];
  t.mock.method(CalendarConnection, 'findOne', () => query(null));

  assert.equal((await getCalendarStatus({ id: userId, role: 'student' })).available, false);
  assert.throws(() => startOAuth('google', { id: userId, role: 'student' }), /not configured/);
});
