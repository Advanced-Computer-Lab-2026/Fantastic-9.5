import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { SLOT_CHANGE_STATUSES } from '../src/constants/academicRules.js';
import { assertInvalid, assertValid, findIndex, oid } from './helpers/modelAssert.js';

const slotChange = (extra = {}) => new SlotChangeRequest({
  student: oid(), term: oid(), offering: oid(), slotType: 'lab', currentSlot: oid(), ...extra,
});

test('SlotChangeRequest (#40–#48)', async (t) => {
  await t.test('a new request is pending with no response and is valid', async () => {
    const request = slotChange({ preferenceNote: 'Prefer group 2' });
    await assertValid(request);
    assert.equal(request.status, 'pending');
    assert.equal(request.replacementSlot, null);
    assert.equal(request.respondedAt, null);
  });

  await t.test('requires student, term, offering, slot type and current slot', async () => {
    await assertInvalid(new SlotChangeRequest({}), 'student', 'term', 'offering', 'slotType', 'currentSlot');
  });

  await t.test('only lecture, tutorial and lab slots, and the four statuses, are allowed', async () => {
    await assertInvalid(slotChange({ slotType: 'seminar' }), 'slotType');
    await assertInvalid(slotChange({ status: 'cancelled' }), 'status');
    for (const status of SLOT_CHANGE_STATUSES) assert.ok(SlotChangeRequest.schema.path('status').enumValues.includes(status));
  });

  await t.test('preference note is limited to 500 characters', async () => {
    await assertInvalid(slotChange({ preferenceNote: 'x'.repeat(501) }), 'preferenceNote');
  });

  await t.test('approval needs a different replacement slot and the responding staff member', async () => {
    await assertInvalid(slotChange({ status: 'approved', respondedBy: oid() }), 'replacementSlot');
    const current = oid();
    await assertInvalid(slotChange({ status: 'approved', currentSlot: current, replacementSlot: current, respondedBy: oid() }), 'replacementSlot');
    await assertInvalid(slotChange({ status: 'approved', replacementSlot: oid() }), 'respondedBy');
    await assertValid(slotChange({ status: 'approved', replacementSlot: oid(), respondedBy: oid(), respondedAt: new Date() }));
  });

  await t.test('rejection records the staff member but no replacement slot is needed', async () => {
    await assertInvalid(slotChange({ status: 'rejected' }), 'respondedBy');
    await assertValid(slotChange({ status: 'rejected', respondedBy: oid(), responseNote: 'No seats' }));
    await assertValid(slotChange({ status: 'withdrawn' }));
  });

  await t.test('allows one pending request per student, course and component', async () => {
    const [, options] = SlotChangeRequest.schema.indexes().find(([spec]) =>
      JSON.stringify(spec) === JSON.stringify({ student: 1, offering: 1, slotType: 1 }));
    assert.equal(options.unique, true);
    assert.deepEqual(options.partialFilterExpression, { status: 'pending' });
    assert.ok(findIndex(SlotChangeRequest, { advisor: 1, status: 1, createdAt: -1 }));
  });
});

const removal = (extra = {}) => new MandatoryCourseRemovalRequest({
  student: oid(), course: oid(), term: oid(), requestedBy: oid(),
  reasonCategory: 'deferral', reason: 'Completed more than 157 hours', ...extra,
});

test('MandatoryCourseRemovalRequest (#64–#69)', async (t) => {
  await t.test('a new request is undecided (pending) and valid', async () => {
    const request = removal();
    await assertValid(request);
    assert.equal(request.decision, null);
  });

  await t.test('requires student, course, term, advisor, reason category and reason', async () => {
    await assertInvalid(new MandatoryCourseRemovalRequest({}), 'student', 'course', 'term', 'requestedBy', 'reasonCategory', 'reason');
    await assertInvalid(removal({ reasonCategory: 'tired' }), 'reasonCategory');
    await assertInvalid(removal({ reason: '   ' }), 'reason');
  });

  await t.test('a decision records who decided and when', async () => {
    await assertInvalid(removal({ decision: 'approved', decisionNote: 'ok' }), 'decision');
    await assertValid(removal({ decision: 'approved', decisionNote: 'ok', decidedBy: oid(), decidedAt: new Date() }));
    await assertInvalid(removal({ decision: 'maybe' }), 'decision');
  });

  await t.test('rejecting requires a response note', async () => {
    await assertInvalid(removal({ decision: 'rejected', decidedBy: oid(), decidedAt: new Date() }), 'decisionNote');
    await assertValid(removal({ decision: 'rejected', decisionNote: 'Still mandatory', decidedBy: oid(), decidedAt: new Date() }));
  });

  await t.test('only one undecided request per student and course', async () => {
    const [, options] = MandatoryCourseRemovalRequest.schema.indexes().find(([spec]) =>
      JSON.stringify(spec) === JSON.stringify({ student: 1, course: 1 }));
    assert.equal(options.unique, true);
    assert.deepEqual(options.partialFilterExpression, { decision: { $type: 'null' } });
  });
});
