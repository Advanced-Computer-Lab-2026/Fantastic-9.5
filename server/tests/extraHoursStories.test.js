import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveRequestStatus,
  getStudentEligibility,
  calculateItemizedPricing,
} from '../src/services/extraHours.service.js';
import {
  EXTRA_HOUR_PRICES_PIASTRES,
  EXTRA_HOURS_MAX_TOTAL_HOURS,
  EXTRA_HOURS_MAX_ABOVE_ALLOWANCE,
} from '../src/constants/academicRules.js';

test('User stories #83, #87, #95, #102, #127 — Extra Hours Suite', async (t) => {
  await t.test('#95 deriveRequestStatus covers all required workflow states', () => {
    // 1. Pending Coordinator Review
    assert.equal(
      deriveRequestStatus({ decision: null, withdrawnAt: null, cancelledAt: null }),
      'Pending Coordinator Review'
    );

    // 2. Rejected
    assert.equal(
      deriveRequestStatus({ decision: 'rejected', withdrawnAt: null, cancelledAt: null }),
      'Rejected'
    );

    // 3. Withdrawn
    assert.equal(
      deriveRequestStatus({ decision: null, withdrawnAt: new Date(), cancelledAt: null }),
      'Withdrawn'
    );

    // 4. Cancelled
    assert.equal(
      deriveRequestStatus({ decision: 'approved', cancelledAt: new Date() }),
      'Cancelled'
    );

    // 5. Approved, awaiting payment choice
    assert.equal(
      deriveRequestStatus({ decision: 'approved', cancelledAt: null }),
      'Awaiting Payment Choice'
    );

    // 6. Approved and Paid
    assert.equal(
      deriveRequestStatus({ decision: 'approved' }, { status: 'succeeded' }),
      'Paid'
    );

    // 7. Approved and Deferred to Next Installment
    assert.equal(
      deriveRequestStatus({ decision: 'approved' }, null, { status: 'outstanding' }),
      'Deferred to Next Installment'
    );

    // 8. Refunded via reversal
    assert.equal(
      deriveRequestStatus({ decision: 'approved' }, { status: 'succeeded' }, null, { kind: 'refund' }),
      'Refunded'
    );

    // 9. Cancelled deferred charge via reversal
    assert.equal(
      deriveRequestStatus({ decision: 'approved' }, null, { status: 'cancelled' }, { kind: 'deferredCancellation' }),
      'Cancelled'
    );
  });

  await t.test('#83 pricing rules: 1000 EGP (100,000 piastres) for repeated, 800 EGP (80,000 piastres) for new', () => {
    assert.equal(EXTRA_HOUR_PRICES_PIASTRES.repeated, 100000);
    assert.equal(EXTRA_HOUR_PRICES_PIASTRES.new, 80000);
    assert.equal(EXTRA_HOURS_MAX_TOTAL_HOURS, 34);
    assert.equal(EXTRA_HOURS_MAX_ABOVE_ALLOWANCE, 3);
  });
});
