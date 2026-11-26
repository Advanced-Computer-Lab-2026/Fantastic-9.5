import assert from 'node:assert/strict';
import { test } from 'node:test';
import crypto from 'node:crypto';
import { CalendarConnection } from '../src/models/CalendarConnection.js';
import { disconnectCalendar, unsyncCalendar } from '../src/services/calendar.service.js';

// #116 removing synced events: "Remove events" and Disconnect delete the class events this app added,
// a refused delete keeps the connection for a retry, and a token this server cannot read asks the
// student to reconnect instead of failing with a 500. Database and Google are mocked.
const actor = { id: 'student', role: 'student' };
const owner = 'connection';

function encryptWith(secret, value) {
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}
const ownKey = () => process.env.JWT_SECRET ?? 'development-calendar-key';

function fixture(t, { accessToken = encryptWith(ownKey(), 'access-token'), ids = ['evt1', 'evt2'], deleteStatus = 204 } = {}) {
  const tracked = ids.map((id, index) => ({ offering: 'offering', slot: 'slot', sessionKey: `term:offering:slot:${index}`, providerEventId: id }));
  const state = { _id: owner, provider: 'google', status: 'connected', accessToken, syncedEvents: tracked };
  const provider = new Map(tracked.map((item) => [item.providerEventId,
    { extendedProperties: { private: { gucScheduleOwner: owner, gucScheduleSession: item.sessionKey } } }]));
  provider.set('personal', {});
  const removedConnections = [];
  const query = (read) => {
    const chain = { select: () => chain, lean: async () => structuredClone(read()) };
    return chain;
  };
  t.mock.method(CalendarConnection, 'findOneAndUpdate', (filter, update) => query(() => {
    if (state.syncLeaseId) return null;
    Object.assign(state, update.$set);
    return state;
  }));
  t.mock.method(CalendarConnection, 'exists', async () => true);
  t.mock.method(CalendarConnection, 'updateOne', async (filter, update) => {
    Object.assign(state, structuredClone(update.$set ?? {}));
    for (const name of Object.keys(update.$unset ?? {})) delete state[name];
    return { matchedCount: 1 };
  });
  t.mock.method(CalendarConnection, 'deleteOne', async (filter) => { removedConnections.push(filter._id); });
  t.mock.method(globalThis, 'fetch', async (url, { method }) => {
    if (String(url).startsWith('https://oauth2.googleapis.com/revoke')) return new Response(null, { status: 200 });
    const id = decodeURIComponent(String(url).split('/').at(-1));
    if (method === 'GET') return provider.has(id) ? Response.json(provider.get(id)) : new Response(null, { status: 404 });
    assert.equal(method, 'DELETE');
    if (deleteStatus >= 300) return new Response(null, { status: deleteStatus });
    provider.delete(id);
    return new Response(null, { status: 204 });
  });
  return { state, provider, removedConnections };
}

test('Remove events deletes every synced series and keeps the connection', async (t) => {
  const { state, provider, removedConnections } = fixture(t);
  assert.deepEqual(await unsyncCalendar(actor), { eventsRemoved: 2 });
  assert.deepEqual([...provider.keys()], ['personal']);
  assert.deepEqual(state.syncedEvents, []);
  assert.equal(state.lastSyncedAt, null);
  assert.equal(state.syncLeaseId, undefined);
  assert.deepEqual(removedConnections, []);
});

test('Disconnect deletes the synced events, then the connection', async (t) => {
  const { provider, removedConnections } = fixture(t, { ids: ['evt1'] });
  assert.deepEqual(await disconnectCalendar(actor), { disconnected: true, eventsRemoved: 1, eventsLeft: 0 });
  assert.deepEqual([...provider.keys()], ['personal']);
  assert.deepEqual(removedConnections, [owner]);
});

test('a refused delete keeps the connection and the remaining ids so the student can retry', async (t) => {
  const { state, removedConnections } = fixture(t, { ids: ['evt1'], deleteStatus: 500 });
  await assert.rejects(disconnectCalendar(actor), { statusCode: 400 });
  assert.deepEqual(removedConnections, []);
  assert.deepEqual(state.syncedEvents.map((item) => item.providerEventId), ['evt1']);
  assert.equal(state.syncLeaseId, undefined);
});

test('when access is already lost, Disconnect reports how many events were left behind', async (t) => {
  const { provider, removedConnections } = fixture(t, { accessToken: encryptWith('another-servers-secret', 'access-token') });
  assert.deepEqual(await disconnectCalendar(actor), { disconnected: true, eventsRemoved: 0, eventsLeft: 2 });
  assert.equal(provider.size, 3);
  assert.deepEqual(removedConnections, [owner]);
});

test('a token encrypted under another key asks to reconnect instead of failing with a 500', async (t) => {
  const { state } = fixture(t, { accessToken: encryptWith('another-servers-secret', 'access-token') });
  await assert.rejects(unsyncCalendar(actor), (error) => error.statusCode === 400 && /Reconnect/.test(error.message));
  assert.equal(state.status, 'error');
  assert.match(state.lastSyncError, /Reconnect/);
});
