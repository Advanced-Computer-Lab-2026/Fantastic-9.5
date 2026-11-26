// Post-commit notification failures must not make a successful student action look failed.
// All database calls are isolated mocks; no shared data or inboxes are changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { submitChange } from '../src/services/slotChange.service.js';
import { withdrawOwn } from '../src/services/studentSlotRequest.service.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';

const actor = { id: 'student', role: 'student' };
const input = { offering: 'offering', slotType: 'lecture', currentSlot: 'current', preferenceNote: 'Prefer Tuesday' };
function query(value) {
  return { session() { return this; }, select() { return this; }, populate() { return this; }, sort() { return this; },
    lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
}

function connected(t) {
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => { delete mongoose.connection.readyState; });
  return t.mock.method(console, 'error', () => {});
}

test('submission reports its saved request when the Advisor notification lookup fails', async t => {
  const logged = connected(t);
  let saved;
  t.mock.method(mongoose.connection, 'transaction', fn => fn({}));
  t.mock.method(AcademicTerm, 'findOne', () => query({ _id: 'term' }));
  t.mock.method(AcademicTerm, 'exists', () => query(true));
  t.mock.method(StudentProfile, 'findOne', () => query({ currentAdvisor: 'advisor' }));
  t.mock.method(Schedule, 'findOne', () => query({ _id: 'schedule', readyForReviewAt: new Date(), entries: [{ offering: 'offering', lectureSlot: 'current' }] }));
  t.mock.method(CourseOffering, 'find', () => query([{ _id: 'offering', course: { code: 'CSEN 301', lectureHours: 2 },
    slots: [{ _id: 'current', type: 'lecture', sessions: [] }] }]));
  t.mock.method(Schedule, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(SlotChangeRequest, 'create', async ([row]) => { saved = row; return [{ id: 'request', status: 'pending' }]; });
  t.mock.method(User, 'findById', () => { throw new Error('Notification lookup unavailable'); });

  assert.deepEqual(await submitChange(actor, input), { id: 'request', status: 'pending' });
  assert.equal(saved.student, actor.id);
  assert.equal(saved.preferenceNote, input.preferenceNote);
  assert.equal(logged.mock.callCount(), 1);
});

test('withdrawal reports success when its post-commit request lookup fails', async t => {
  const logged = connected(t);
  let status = 'pending';
  t.mock.method(StudentProfile, 'exists', () => query(true));
  t.mock.method(SlotChangeRequest, 'updateOne', async () => { status = 'withdrawn'; return { modifiedCount: 1 }; });
  t.mock.method(SlotChangeRequest, 'findById', () => { throw new Error('Notification request lookup unavailable'); });

  assert.deepEqual(await withdrawOwn('request', actor), { id: 'request', status: 'withdrawn' });
  assert.equal(status, 'withdrawn');
  assert.equal(logged.mock.callCount(), 1);
});

test('withdrawal reports success when its post-commit Advisor lookup fails', async t => {
  const logged = connected(t);
  t.mock.method(StudentProfile, 'exists', () => query(true));
  t.mock.method(SlotChangeRequest, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(SlotChangeRequest, 'findById', () => query(input));
  t.mock.method(User, 'findById', () => { throw new Error('Notification recipient lookup unavailable'); });

  assert.deepEqual(await withdrawOwn('request', actor), { id: 'request', status: 'withdrawn' });
  assert.equal(logged.mock.callCount(), 1);
});

test('a failed withdrawal write still fails and never attempts a notification', async t => {
  connected(t);
  t.mock.method(StudentProfile, 'exists', () => query(true));
  t.mock.method(SlotChangeRequest, 'updateOne', async () => { throw new Error('Request write failed'); });
  const lookup = t.mock.method(SlotChangeRequest, 'findById', () => { throw new Error('Must not notify'); });

  await assert.rejects(() => withdrawOwn('request', actor), /Request write failed/);
  assert.equal(lookup.mock.callCount(), 0);
});
