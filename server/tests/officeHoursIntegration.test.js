// Opt in with OFFICE_HOURS_TEST_URI pointing to a development replica set.
// Each run owns a new database. Only Google's HTTP responses are simulated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { OfficeHourSlot } from '../src/models/OfficeHourSlot.js';
import { signSessionToken } from '../src/services/session.service.js';

const uri = process.env.OFFICE_HOURS_TEST_URI;
test('office hours through HTTP, MongoDB transactions and calendar callbacks', { skip: !uri }, async (t) => {
  process.env.JWT_SECRET = randomUUID();
  process.env.GOOGLE_CALENDAR_CLIENT_ID = 'test-calendar';
  process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'test-secret';
  // Atlas allows database names up to 38 bytes.
  const dbName = 'oh_test_' + randomUUID().replaceAll('-', '').slice(0, 20);
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const http = globalThis.fetch;
  const events = new Map();
  let providerOffline = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const sub = options.body.get('code');
      const claims = Buffer.from(JSON.stringify({ sub })).toString('base64url');
      return Response.json({ access_token: sub, id_token: 'test.' + claims + '.test' });
    }
    assert.match(url, /^https:\/\/www.googleapis.com\/calendar\/v3\//);
    if (providerOffline) return new Response(null, { status: 503 });
    const id = new URL(url).pathname.split('/').pop();
    const token = options.headers.Authorization;
    if (options.method === 'GET') return events.has(token + id)
      ? Response.json(events.get(token + id)) : new Response(null, { status: 404 });
    if (options.method === 'DELETE') {
      assert.ok(events.delete(token + id));
      return new Response(null, { status: 204 });
    }
    assert.equal(options.method, 'POST');
    const event = JSON.parse(options.body);
    events.set(token + event.id, event);
    return Response.json(event);
  });

  async function account(name, role) {
    const domain = role === 'student' ? 'student.guc.edu.eg' : 'guc.edu.eg';
    const user = await User.create({ fullName: name, role, email: name + '@' + domain, passwordHash: 'fixture' });
    return 'session=' + signSessionToken(user._id);
  }
  const advisor = await account('Advisor', 'advisor');
  const students = [await account('First', 'student'), await account('Second', 'student')];
  function request(cookie, path, method = 'GET', body) {
    return http(base + path, { method, redirect: 'manual', headers: { cookie, 'content-type': 'application/json' },
      body: body && JSON.stringify(body) });
  }
  const office = (cookie, path, method, body) => request(cookie, '/office-hours' + path, method, body);
  const data = async (response) => {
    assert.ok(response.ok, String(response.status));
    return (await response.json()).data;
  };
  await t.test('students and advisors connect Google, and class sync stays student-only', async () => {
    for (const [i, user] of [advisor, ...students].entries()) {
      const auth = await request(user, '/calendar/oauth/google');
      assert.equal(auth.status, 302);
      const state = new URL(auth.headers.get('location')).searchParams.get('state');
      const callback = await request(user, '/calendar/oauth/google/callback?code=user' + i + '&state=' + encodeURIComponent(state));
      assert.match(callback.headers.get('location'), /status=connected/);
      assert.equal((await data(await request(user, '/calendar/status'))).connected, true);
    }
    assert.equal((await request(advisor, '/calendar/sync', 'POST')).status, 403);
  });

  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const block = { date, startTime: '10:00', endTime: '11:00', slotLengthMinutes: 15, location: 'C7.204' };
  let published;
  await t.test('overlapping parallel publishes commit exactly one block', async () => {
    assert.equal((await office(students[0], '/blocks', 'POST', block)).status, 403);
    const results = await Promise.all([0, 1].map(() => office(advisor, '/blocks', 'POST', block)));
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
    published = await data(results.find(r => r.ok));
    assert.equal(published.slots.length, 4);
  });
  const slot = published.slots[0];
  const blocked = published.slots[1];
  const last = published.slots.at(-1);
  const book = (user, target = slot) => office(user, '/slots/' + target.id + '/book', 'POST', { topic: 'Elective choices' });
  const booking = '/bookings/' + slot.id;
  let winner, outsider;
  await t.test('a blocked range rejects booking and two students racing for a free stop get 201 and 409', async () => {
    assert.equal((await office(advisor, '/slots/' + blocked.id + '/block', 'PATCH',
      { status: 'blocked', reason: 'tutorial', toSlot: last.id })).status, 200);
    assert.equal((await book(students[0], last)).status, 409);
    const results = await Promise.all(students.map(user => book(user)));
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
    assert.match((await results.find(r => !r.ok).json()).error.message, /just booked/);
    winner = students[results.findIndex(r => r.ok)];
    outsider = students.find(user => user !== winner);
    assert.equal((await office(advisor, '/blocks/' + published.id, 'DELETE')).status, 409);
    const [fullAdvisor] = await data(await office(outsider, '/advisors'));
    assert.equal(fullAdvisor.freeSlots, 0);
    assert.deepEqual(fullAdvisor.days, [date]);
    const day = await data(await office(outsider, '/slots?advisor=' + fullAdvisor.userId + '&date=' + date));
    assert.equal(day.blocks[0].slots[0].status, 'booked');
    assert.ok(!('booking' in day.blocks[0].slots[0]));
  });
  await t.test('both participants receive the booking, a private invite and a Google event', async () => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const saved = await OfficeHourSlot.findById(slot.id).lean();
      if (Object.keys(saved.booking.calendarEventIds ?? {}).length === 2) break;
      await delay(20);
    }
    for (const user of [advisor, winner]) {
      const rows = await data(await office(user, '/bookings/mine'));
      assert.equal(rows.upcoming[0].calendarAdded, true);
      assert.equal(rows.upcoming[0].topic, 'Elective choices');
      const invite = await office(user, booking + '/ics');
      assert.equal(invite.status, 200);
      assert.match(await invite.text(), /LOCATION:C7.204\r\nDESCRIPTION:Elective choices/);
    }
    assert.equal(events.size, 2);
    for (const event of events.values()) {
      assert.equal(event.start.timeZone, 'Africa/Cairo');
      assert.equal(event.start.dateTime, slot.startsAt);
      assert.equal(event.end.dateTime, slot.endsAt);
    }
    assert.equal((await office(outsider, booking + '/ics')).status, 404);
    assert.equal((await office(outsider, booking + '/cancel', 'POST')).status, 409);
  });
  await t.test('cancel removes both events, notifies the other participant and releases the slot', async () => {
    assert.equal((await office(advisor, booking + '/cancel', 'POST')).status, 200);
    assert.equal(events.size, 0);
    assert.equal((await office(advisor, booking + '/cancel', 'POST')).status, 409);
    for (const [user, title] of [[winner, 'Office hours cancelled'], [advisor, 'Office hours booked']]) {
      const inbox = await data(await request(user, '/notifications'));
      assert.equal(inbox.notifications[0].title, title);
      assert.equal(inbox.notifications[0].related.id, slot.id);
    }
    providerOffline = true;
    assert.equal((await book(outsider)).status, 201);
    assert.equal((await office(outsider, booking + '/cancel', 'POST')).status, 200);
    assert.equal((await office(advisor, '/blocks/' + published.id, 'DELETE')).status, 200);
  });
  await t.test('started meetings move to Past and neither participant can cancel', async () => {
    const next = await data(await office(advisor, '/blocks', 'POST', block));
    const first = next.slots[0];
    await data(await book(winner, first));
    await OfficeHourSlot.updateOne({ _id: first.id }, { $set: {
      startsAt: new Date(Date.now() - 1200000), endsAt: new Date(Date.now() - 300000),
    } });
    for (const user of [winner, advisor]) {
      const rows = await data(await office(user, '/bookings/mine'));
      assert.equal(rows.past[0].id, first.id);
      assert.equal(rows.upcoming.length, 0);
      assert.equal((await office(user, '/bookings/' + first.id + '/cancel', 'POST')).status, 409);
    }
  });
});
