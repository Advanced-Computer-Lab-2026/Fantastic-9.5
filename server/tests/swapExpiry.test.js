import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { SwapRequest } from '../src/models/SwapRequest.js';
import { expireSwapRequests } from '../src/services/swapExpiry.service.js';
import { deriveStatus } from '../src/services/scheduleWorkflow.service.js';

// #38 expiry with isolated mocks: never connects to or writes the shared database.
function termQuery(terms) {
  const chain = { select: () => chain, lean: async () => terms };
  return chain;
}

test('User story 38 open swap requests expire after the swap deadline', async (t) => {
  await t.test('expires only open requests in terms whose deadline has passed', async (t) => {
    const now = new Date('2026-11-18T12:00:00.000Z');
    let termFilter; let update;
    t.mock.method(AcademicTerm, 'find', (filter) => { termFilter = filter; return termQuery([{ _id: 'term-past' }]); });
    t.mock.method(SwapRequest, 'updateMany', async (filter, change) => { update = { filter, change }; return { modifiedCount: 2 }; });
    const result = await expireSwapRequests({ now });
    assert.deepEqual(result, { expired: 2 });
    assert.equal(termFilter.swapDeadline.$lte, now);
    assert.equal(update.filter.status, 'open', 'completed and withdrawn requests are never touched');
    assert.deepEqual(update.filter.term, { $in: ['term-past'] });
    assert.equal(update.filter.student, undefined);
    assert.equal(update.change.$set.status, 'expired');
    assert.equal(update.change.$set.statusChangedAt, now);
    assert.equal(update.change.$set.statusChangedBy, null, 'expiry is a system action');
  });

  await t.test('can be limited to one student', async (t) => {
    let filter;
    t.mock.method(AcademicTerm, 'find', () => termQuery([{ _id: 'term-past' }]));
    t.mock.method(SwapRequest, 'updateMany', async (value) => { filter = value; return { modifiedCount: 1 }; });
    await expireSwapRequests({ student: 'student-1' });
    assert.equal(filter.student, 'student-1');
  });

  await t.test('does nothing while every deadline is still ahead', async (t) => {
    t.mock.method(AcademicTerm, 'find', () => termQuery([]));
    const updateMany = t.mock.method(SwapRequest, 'updateMany', async () => ({ modifiedCount: 0 }));
    assert.deepEqual(await expireSwapRequests(), { expired: 0 });
    assert.equal(updateMany.mock.callCount(), 0);
  });

  await t.test('an expired latest request shows Swap Expired in the student directory', () => {
    const status = deriveStatus({ studentType: 'normal' }, { processedAt: new Date() }, { swap: { status: 'expired' }, pending: [] });
    assert.deepEqual(status, { workflowStatus: 'Swap Expired', blockingStep: 'No blocking step' });
  });
});
