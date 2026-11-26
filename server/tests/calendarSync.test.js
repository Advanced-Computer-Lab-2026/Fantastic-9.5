import assert from 'node:assert/strict';
import { test } from 'node:test';
import crypto from 'node:crypto';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CalendarConnection } from '../src/models/CalendarConnection.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { buildCalendarEvents } from '../src/services/calendarEvents.service.js';
import { completeOAuth, startOAuth, syncCalendar } from '../src/services/calendar.service.js';

const term = {
  _id: 'term', season: 'winter', academicYear: '2026/2027',
  termStartDate: new Date('2026-09-05'), termEndDate: new Date('2026-11-07'),
  teachingStartDate: new Date('2026-09-19'), teachingEndDate: new Date('2026-10-24'),
};
const saturday = { day: 'saturday', startMinute: 540, endMinute: 660, room: 'C3.201' };
const monday = { ...saturday, day: 'monday', startMinute: 720, endMinute: 1440, room: 'Lab 1' };
const course = { code: 'CSEN 102', name: 'Intro to Computer Science', lectureHours: 4 };
const actor = { id: 'student', role: 'student' };

test('calendar meets on campus weekdays between academic term dates across Cairo DST', () => {
  const [first, second] = buildCalendarEvents(term, [{
    ...course, offering: 'offering', instructors: ['Dr. Test'],
    groups: [{ id: 'slot', type: 'lecture', sessions: [saturday, monday] }],
  }], 'connection').values();
  assert.deepEqual(first.event.start, { dateTime: '2026-09-05T09:00:00', timeZone: 'Africa/Cairo' });
  assert.deepEqual(first.event.recurrence, ['RRULE:FREQ=WEEKLY;UNTIL=20261107T215959Z']);
  assert.equal(first.event.summary, 'CSEN 102 - Intro to Computer Science (Lecture)');
  assert.match(first.event.description, /Instructor: Dr. Test/);
  assert.equal(first.event.location, 'C3.201');
  assert.deepEqual(second.event.end, { dateTime: '2026-09-08T00:00:00', timeZone: 'Africa/Cairo' });
  assert.notEqual(first.event.extendedProperties.private.gucScheduleSession, second.event.extendedProperties.private.gucScheduleSession);
});


test('OAuth state is bound to the same signed-in student', async (t) => {
  const oldCredentials = [process.env.GOOGLE_CALENDAR_CLIENT_ID, process.env.GOOGLE_CALENDAR_CLIENT_SECRET];
  [process.env.GOOGLE_CALENDAR_CLIENT_ID, process.env.GOOGLE_CALENDAR_CLIENT_SECRET] = ['test-id', 'test-secret'];
  t.after(() => {
    for (const [index, key] of ['GOOGLE_CALENDAR_CLIENT_ID', 'GOOGLE_CALENDAR_CLIENT_SECRET'].entries()) {
      if (oldCredentials[index] === undefined) delete process.env[key];
      else process.env[key] = oldCredentials[index];
    }
  });
  const state = new URL(startOAuth('google', actor)).searchParams.get('state');
  const fetchMock = t.mock.method(globalThis, 'fetch', () => assert.fail('Provider should not be contacted'));
  await assert.rejects(completeOAuth({ provider: 'google', code: 'test', state }, { ...actor, id: 'other' }), { statusCode: 403 });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('calendar retries recover a lost response and reconcile only owned processed events', async (t) => {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(process.env.JWT_SECRET ?? 'development-calendar-key').digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const token = Buffer.concat([cipher.update('access-token', 'utf8'), cipher.final()]);
  const accessToken = [iv, cipher.getAuthTag(), token].map((part) => part.toString('base64url')).join('.');
  const state = { _id: 'connection', provider: 'google', accessToken, syncedEvents: [{ providerEventId: 'legacy' }] };
  const meetings = [structuredClone(saturday), structuredClone(monday)];
  const entries = [{ offering: 'offering', lectureSlot: 'slot' }];
  const provider = new Map([['legacy', {}], ['personal', {}]]);
  let processed = true;
  let lost = true;
  let writes = 0;
  const query = (read) => {
    const chain = { select: () => chain, sort: () => chain, populate: () => chain, lean: async () => structuredClone(read()) };
    return chain;
  };
  t.mock.method(AcademicTerm, 'findOne', () => query(() => term));
  t.mock.method(Schedule, 'findOne', (filter) => {
    assert.deepEqual(filter, { student: actor.id, term: term._id, processedAt: { $type: 'date' } });
    return query(() => processed ? { entries } : null);
  });
  t.mock.method(CourseOffering, 'find', () => query(() => [{
    _id: 'offering', course, instructors: [], slots: [{ _id: 'slot', type: 'lecture', sessions: meetings }],
  }]));
  t.mock.method(CalendarConnection, 'findOneAndUpdate', (filter, update) => {
    assert.equal(filter.user, actor.id);
    return query(() => {
      if (state.syncLeaseId) return null;
      Object.assign(state, update.$set);
      return state;
    });
  });
  t.mock.method(CalendarConnection, 'exists', async () => true);
  t.mock.method(CalendarConnection, 'updateOne', async (filter, update) => {
    assert.equal(filter.syncLeaseId, state.syncLeaseId);
    Object.assign(state, structuredClone(update.$set ?? {}));
    for (const name of Object.keys(update.$unset ?? {})) delete state[name];
    return { matchedCount: 1 };
  });
  t.mock.method(globalThis, 'fetch', async (url, { method, body }) => {
    const id = String(url).split('/').at(-1);
    if (method === 'GET') return provider.has(id) ? Response.json(provider.get(id)) : new Response(null, { status: 404 });
    writes++;
    if (method === 'DELETE') {
      provider.delete(id);
      return new Response(null, { status: 204 });
    }
    const event = JSON.parse(body);
    if (method === 'PATCH') {
      provider.set(id, event);
      return Response.json(event);
    }
    assert.equal(method, 'POST');
    assert.ok(state.syncedEvents.some((item) => item.providerEventId === event.id && item.pending));
    provider.set(event.id, event);
    if (lost) {
      lost = false;
      throw new Error('Simulated lost response after Google inserted the event');
    }
    return Response.json(event);
  });

  await assert.rejects(syncCalendar(actor), /lost response/);
  const [firstId] = state.syncedEvents.map((item) => item.providerEventId);
  assert.ok(provider.has(firstId));
  assert.ok(!provider.has('legacy'));

  const result = await syncCalendar(actor);
  assert.equal(result.syncedEvents, 2);
  assert.equal(provider.size, 3);
  assert.equal(state.syncedEvents[0].providerEventId, firstId);
  meetings[0].room = 'Updated room';
  meetings.pop();
  await syncCalendar(actor);
  assert.equal(provider.size, 2);
  assert.deepEqual(provider.get('personal'), {});
  assert.equal(provider.get(firstId).location, 'Updated room');

  processed = false;
  const previousWrites = writes;
  await assert.rejects(syncCalendar(actor), { statusCode: 400 });
  assert.equal(writes, previousWrites);
  state.syncLeaseId = 'other-request';
  await assert.rejects(syncCalendar(actor), { statusCode: 409 });
});
