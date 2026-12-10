// Office hours (#98): slot generation in Cairo time, publishing rules, blocking, and booking —
// including the double-booking race. All database calls are isolated mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { OfficeHourBlock } from '../src/models/OfficeHourBlock.js';
import { OfficeHourSlot } from '../src/models/OfficeHourSlot.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { CalendarConnection } from '../src/models/CalendarConnection.js';
import { OfficeHourBookingLock } from '../src/models/OfficeHourBookingLock.js';
import { generateSlots } from '../src/services/officeHoursSlots.js';
import { publishBlock, setSlotBlock } from '../src/services/officeHoursPublish.service.js';
import { bookSlot } from '../src/services/officeHoursBooking.service.js';
import { validateBooking, validatePublish, validateSlotBlock } from '../src/middleware/officeHoursValidation.js';
import { BadRequestError, ConflictError } from '../src/utils/errors.js';

const id = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'));
const advisor = { id: String(id(1)), role: 'advisor' };
const student = (n) => ({ id: String(id(10 + n)), role: 'student' });
const NOW = new Date('2027-03-01T08:00:00Z');
const HOUR = 3_600_000;

// A chainable query stub resolving to `value` (or to `value()` at the moment it is awaited).
function query(value) {
  const q = { select() { return q; }, populate() { return q; }, sort() { return q; }, session() { return q; },
    lean: async () => (typeof value === 'function' ? value() : value) };
  q.then = (resolve, reject) => q.lean().then(resolve, reject);
  return q;
}

const runValidation = (middleware, req) => { middleware(req, {}, () => {}); return req.validated; };

test('slots are cut in Cairo time in summer and winter and a short remainder is dropped', () => {
  const summer = generateSlots({ date: '2027-07-01', startTime: '10:00', endTime: '11:10', slotLengthMinutes: 20 });
  assert.deepEqual(summer.map((slot) => slot.startsAt.toISOString()),
    ['2027-07-01T07:00:00.000Z', '2027-07-01T07:20:00.000Z', '2027-07-01T07:40:00.000Z']);
  assert.equal(summer.at(-1).endsAt.toISOString(), '2027-07-01T08:00:00.000Z');
  const winter = generateSlots({ date: '2027-01-10', startTime: '09:00', endTime: '09:30', slotLengthMinutes: 15 });
  assert.deepEqual(winter.map((slot) => slot.startsAt.toISOString()), ['2027-01-10T07:00:00.000Z', '2027-01-10T07:15:00.000Z']);
});

test('publish validation rejects a start after the end, odd slot lengths and extra fields', () => {
  const body = { date: '2027-03-02', startTime: '10:00', endTime: '12:00', slotLengthMinutes: 15, location: ' C7.204 ' };
  assert.equal(runValidation(validatePublish, { body }).location, 'C7.204');
  assert.throws(() => runValidation(validatePublish, { body: { ...body, startTime: '12:00', endTime: '10:00' } }), BadRequestError);
  assert.throws(() => runValidation(validatePublish, { body: { ...body, slotLengthMinutes: 7 } }), BadRequestError);
  assert.throws(() => runValidation(validatePublish, { body: { ...body, date: '2027-02-30' } }), BadRequestError);
  assert.throws(() => runValidation(validatePublish, { body: { ...body, date: '2027-99-99' } }), BadRequestError);
  assert.throws(() => runValidation(validatePublish, { body: { ...body, advisor: 'someone-else' } }), BadRequestError);
});

test('a blocked slot needs a reason and a booking needs a topic', () => {
  const params = { id: String(id(50)) };
  assert.deepEqual(runValidation(validateSlotBlock, { params, body: { status: 'blocked', reason: 'tutorial' } }),
    { status: 'blocked', reason: 'tutorial', toSlot: null });
  assert.throws(() => runValidation(validateSlotBlock, { params, body: { status: 'blocked' } }), BadRequestError);
  assert.throws(() => runValidation(validateBooking, { body: { topic: '  ' } }), BadRequestError);
  assert.throws(() => runValidation(validateBooking, { body: { topic: 'x'.repeat(201) } }), BadRequestError);
  assert.equal(runValidation(validateBooking, { body: { topic: ' Graduation plan ' } }).topic, 'Graduation plan');
});

test('publishing rejects past times and overlap with the advisor\'s other office hours', async (t) => {
  const input = { date: '2027-03-02', startTime: '10:00', endTime: '12:00', slotLengthMinutes: 15, location: 'C7.204' };
  await assert.rejects(publishBlock(advisor, input, new Date('2027-03-03T00:00:00Z')), BadRequestError);
  t.mock.method(mongoose.connection, 'transaction', (work) => work({}));
  t.mock.method(OfficeHourBookingLock, 'updateOne', async () => ({}));
  t.mock.method(OfficeHourBlock, 'findOne', () => query({ date: '2027-03-02', startTime: '11:00', endTime: '13:00' }));
  await assert.rejects(publishBlock(advisor, input, NOW), (error) => error instanceof ConflictError && /11:00/.test(error.message));
});

test('blocking a range is rejected when a slot in it is booked', async (t) => {
  const block = id(40);
  const slots = [0, 1, 2].map((n) => ({ _id: id(60 + n), block, startsAt: new Date(NOW.getTime() + HOUR + n * 900_000),
    status: n === 1 ? 'booked' : 'free' }));
  t.mock.method(OfficeHourSlot, 'findOne', (filter) => query(slots.find((slot) => String(slot._id) === String(filter._id))));
  t.mock.method(OfficeHourSlot, 'find', () => query(slots));
  const updateMany = t.mock.method(OfficeHourSlot, 'updateMany', async () => ({ matchedCount: 0 }));
  await assert.rejects(setSlotBlock(advisor, String(slots[0]._id), { status: 'blocked', reason: 'locked', toSlot: String(slots[2]._id) }, NOW),
    ConflictError);
  assert.equal(updateMany.mock.callCount(), 0);
});

// Office-hour slots in "the database", 15 minutes each, `hours` after NOW. findOneAndUpdate only matches a free
// slot, as MongoDB does atomically. The transaction mock serializes one student's bookings, as the lock document
// does in MongoDB (the second is retried after the first commits); different students still run at once.
function slotsDb(t, specs) {
  const slots = specs.map(({ hours = 1, advisor: owner = 1, ...rest }, n) => ({
    _id: id(70 + n), advisor: id(owner), startsAt: new Date(NOW.getTime() + hours * HOUR),
    endsAt: new Date(NOW.getTime() + hours * HOUR + 900_000), status: 'free', booking: null, ...rest,
  }));
  const byId = (value) => slots.find((slot) => String(slot._id) === String(value));
  const locks = new Map();
  t.mock.method(mongoose.connection, 'transaction', async (work) => {
    const session = {};
    try { return await work(session); } finally { session.release?.(); }
  });
  t.mock.method(OfficeHourBookingLock, 'updateOne', async (filter, update, { session }) => {
    if (!session) return;
    const key = String(filter._id);
    const previous = locks.get(key) ?? Promise.resolve();
    let release;
    const mine = new Promise((resolve) => { release = resolve; });
    locks.set(key, previous.then(() => mine));
    session.release = release;
    await previous;
  });
  t.mock.method(OfficeHourSlot, 'findById', (value) => query(() => (byId(value) ? { ...byId(value) } : null)));
  t.mock.method(OfficeHourSlot, 'find', (filter) => query(() => slots.filter((slot) => slot.status === filter.status
    && String(slot.booking?.student) === String(filter['booking.student']) && slot.endsAt > filter.endsAt.$gt)
    .map((slot) => ({ ...slot }))));
  t.mock.method(OfficeHourSlot, 'findOneAndUpdate', (filter, update) => query(() => {
    const slot = byId(filter._id);
    if (!slot || slot.status !== filter.status || slot.startsAt <= filter.startsAt.$gt) return null;
    Object.assign(slot, update.$set);
    return { ...slot, block: { location: 'C7.204', date: '2027-03-01' } };
  }));
  t.mock.method(User, 'findById', () => query({ fullName: 'Dr. Advisor' }));
  // Advisor notification and calendar lookup (neither participant is connected).
  slots.notified = t.mock.method(Notification, 'findOneAndUpdate', async (filter) => ({ _id: id(90), ...filter }));
  t.mock.method(CalendarConnection, 'findOne', () => query(null));
  return slots;
}

const book = (who, slot, topic = 'Course choice') => bookSlot(student(who), String(slot._id), { topic }, NOW);
const bookedBy = (who) => ({ status: 'booked', booking: { student: id(10 + who), topic: 'Earlier', bookedAt: NOW } });

test('two students booking the same slot at once: one succeeds, the other gets a 409', async (t) => {
  const slots = slotsDb(t, [{}]);
  const [slot] = slots;
  const results = await Promise.allSettled([book(1, slot, 'Electives for next term'), book(2, slot, 'Graduation plan')]);
  const won = results.filter((result) => result.status === 'fulfilled');
  const lost = results.filter((result) => result.status === 'rejected');
  assert.equal(won.length, 1);
  assert.equal(lost.length, 1);
  assert.ok(lost[0].reason instanceof ConflictError);
  assert.equal(lost[0].reason.statusCode, 409);
  assert.match(lost[0].reason.message, /just booked/);
  assert.equal(slot.status, 'booked');
  assert.equal(won[0].value.location, 'C7.204');
  assert.equal(won[0].value.advisorName, 'Dr. Advisor');
  // Notification and calendar recipients must remain user ids.
  assert.ok(slot.advisor instanceof mongoose.Types.ObjectId);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(slots.notified.mock.callCount(), 1, 'the advisor is notified once, for the winning booking');
  assert.equal(String(slots.notified.mock.calls[0].arguments[0].recipient), String(slot.advisor));
});

test('a blocked slot rejects a booking', async (t) => {
  const [slot] = slotsDb(t, [{ status: 'blocked', blockReason: 'tutorial' }]);
  await assert.rejects(book(1, slot), (error) => error instanceof ConflictError && /not open/.test(error.message));
  assert.equal(slot.status, 'blocked');
});

test('a student cannot hold two bookings at the same time, even with different advisors', async (t) => {
  const [held, other] = slotsDb(t, [{ advisor: 1, ...bookedBy(1) }, { advisor: 2 }]);
  await assert.rejects(book(1, other), (error) => error instanceof ConflictError && /at this time/.test(error.message));
  assert.equal(other.status, 'free');
  assert.equal(held.status, 'booked');
});

test('one student booking two advisors at the same time at once: only one booking is made', async (t) => {
  const slots = slotsDb(t, [{ advisor: 1 }, { advisor: 2 }]);
  const results = await Promise.allSettled([book(1, slots[0]), book(1, slots[1])]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
  assert.match(results.find((result) => result.status === 'rejected').reason.message, /at this time/);
  assert.equal(slots.filter((slot) => slot.status === 'booked').length, 1);
});

test('a student holds one upcoming booking per advisor, and can book again once it is over', async (t) => {
  const [, later] = slotsDb(t, [{ advisor: 1, hours: 1, ...bookedBy(1) }, { advisor: 1, hours: 3 }]);
  await assert.rejects(book(1, later), (error) => error instanceof ConflictError && /with this advisor/.test(error.message));
  assert.equal(later.status, 'free');

  t.mock.reset();
  const [, next] = slotsDb(t, [{ advisor: 1, hours: -2, ...bookedBy(1) }, { advisor: 1, hours: 3 }]);
  await book(1, next);
  assert.equal(next.status, 'booked', 'a past meeting no longer counts');
});

test('a student holds at most 3 upcoming bookings in all', async (t) => {
  const slots = slotsDb(t, [
    { advisor: 1, hours: 1, ...bookedBy(1) }, { advisor: 2, hours: 2, ...bookedBy(1) }, { advisor: 3, hours: 3, ...bookedBy(1) },
    { advisor: 4, hours: 4 },
  ]);
  await assert.rejects(book(1, slots[3]), (error) => error instanceof ConflictError && /3 upcoming bookings/.test(error.message));
  await book(2, slots[3]);
  assert.equal(slots[3].status, 'booked', 'another student is not limited by them');
});

test('advisor cards list each advisor\'s free days and slot count, soonest first', async (t) => {
  const { listOfficeHourAdvisors } = await import('../src/services/officeHoursBooking.service.js');
  const [rana, karim] = [id(2), id(3)];
  t.mock.method(OfficeHourSlot, 'aggregate', async () => [
    { _id: id(41), advisor: rana, free: 3, nextAt: new Date('2027-03-03T08:00:00Z') },
    { _id: id(42), advisor: rana, free: 2, nextAt: new Date('2027-03-05T08:00:00Z') },
    { _id: id(43), advisor: karim, free: 4, nextAt: new Date('2027-03-02T08:00:00Z') },
  ]);
  t.mock.method(OfficeHourBlock, 'find', () => query([
    { _id: id(41), date: '2027-03-03' }, { _id: id(42), date: '2027-03-05' }, { _id: id(43), date: '2027-03-02' },
  ]));
  t.mock.method(User, 'find', () => query([
    { _id: rana, fullName: 'Rana Mansour', email: 'rana@guc.edu.eg' }, { _id: karim, fullName: 'Karim Saleh', email: 'karim@guc.edu.eg' },
  ]));
  const cards = await listOfficeHourAdvisors(NOW);
  assert.deepEqual(cards.map((card) => [card.fullName, card.days, card.freeSlots]), [
    ['Karim Saleh', ['2027-03-02'], 4],
    ['Rana Mansour', ['2027-03-03', '2027-03-05'], 5],
  ]);
});
