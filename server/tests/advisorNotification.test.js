// #119 Advisor notifications for new assignments and slot-change submissions/withdrawals.
// Isolated: the models are mocked and the connection is reported as open; nothing touches Atlas.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Notification } from '../src/models/Notification.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { notifyAdvisorAssigned, notifySlotChange } from '../src/services/advisorNotification.service.js';

const ids = { student: '640000000000000000000001', advisor: '640000000000000000000004',
  request: '670000000000000000000001', assignment: '680000000000000000000001', offering: '690000000000000000000001' };
const query = (value) => ({ select() { return this; }, populate() { return this; }, lean: async () => value });

function fixture(t, { currentAdvisor = ids.advisor, failWrite = false } = {}) {
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => { delete mongoose.connection.readyState; });
  const written = [];
  t.mock.method(User, 'findById', () => query({ _id: ids.student, fullName: 'Omar Khaled' }));
  t.mock.method(StudentProfile, 'findOne', () => query({ studentId: '64-100', currentAdvisor }));
  t.mock.method(CourseOffering, 'findById', () => query({ course: { code: 'CSEN 401' } }));
  t.mock.method(Notification, 'findOneAndUpdate', async (filter, update) => {
    if (failWrite) throw new Error('write failed');
    written.push({ filter, doc: update.$setOnInsert });
    return update.$setOnInsert;
  });
  return written;
}

test('a newly assigned Advisor is notified once, naming the student', async (t) => {
  const written = fixture(t);
  await notifyAdvisorAssigned({ advisorId: ids.advisor, studentId: ids.student, assignmentId: ids.assignment });
  assert.equal(written.length, 1);
  const { filter, doc } = written[0];
  assert.equal(String(doc.recipient), ids.advisor);
  assert.equal(doc.title, 'New advising student assigned');
  assert.match(doc.message, /Omar Khaled \(64-100\)/);
  assert.deepEqual(doc.related, { kind: 'advisorAssignment', item: ids.assignment });
  assert.equal(filter.dedupeKey, `advisorAssignment:${ids.assignment}`);
});

test('the current Advisor is notified when a slot-change request is submitted or withdrawn', async (t) => {
  const written = fixture(t);
  for (const event of ['submitted', 'withdrawn']) {
    await notifySlotChange({ requestId: ids.request, studentId: ids.student, offeringId: ids.offering, slotType: 'tutorial', event });
  }
  assert.equal(written.length, 2);
  const [submitted, withdrawn] = written.map((entry) => entry.doc);
  assert.equal(String(submitted.recipient), ids.advisor);
  assert.equal(submitted.title, 'Slot-change request submitted');
  assert.match(submitted.message, /Omar Khaled \(64-100\) requested a change to their tutorial slot in CSEN 401/);
  assert.equal(withdrawn.title, 'Slot-change request withdrawn');
  assert.match(withdrawn.message, /withdrew their tutorial slot-change request in CSEN 401/);
  assert.deepEqual(written.map((entry) => entry.filter.dedupeKey),
    [`slotChangeRequest:${ids.request}:submitted`, `slotChangeRequest:${ids.request}:withdrawn`]);
});

test('no notification when the student has no Advisor', async (t) => {
  const written = fixture(t, { currentAdvisor: null });
  const result = await notifySlotChange({ requestId: ids.request, studentId: ids.student, offeringId: ids.offering, slotType: 'lab', event: 'submitted' });
  assert.equal(result, null);
  assert.equal(written.length, 0);
});

test('a failed notification write never fails the committed action', async (t) => {
  fixture(t, { failWrite: true });
  t.mock.method(console, 'error', () => {});
  assert.equal(await notifyAdvisorAssigned({ advisorId: ids.advisor, studentId: ids.student, assignmentId: ids.assignment }), null);
  assert.equal(await notifySlotChange({ requestId: ids.request, studentId: ids.student, offeringId: ids.offering, slotType: 'lab', event: 'withdrawn' }), null);
});

test('nothing is looked up or written without a database connection', async (t) => {
  t.mock.method(User, 'findById', () => { throw new Error('Must not query'); });
  t.mock.method(Notification, 'findOneAndUpdate', () => { throw new Error('Must not write'); });
  assert.equal(await notifyAdvisorAssigned({ advisorId: ids.advisor, studentId: ids.student, assignmentId: ids.assignment }), null);
  assert.equal(await notifySlotChange({ requestId: ids.request, studentId: ids.student, event: 'submitted' }), null);
});
