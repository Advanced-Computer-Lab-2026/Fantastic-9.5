import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../src/models/ExtraHoursPayment.js';
import { DeferredCharge } from '../src/models/DeferredCharge.js';
import { ExtraHoursReversal } from '../src/models/ExtraHoursReversal.js';
import { EXTRA_HOUR_PRICES_PIASTRES } from '../src/constants/academicRules.js';
import { assertInvalid, assertValid, invalidPaths, oid } from './helpers/modelAssert.js';

const item = (extra = {}) => ({ course: oid(), hours: 3, kind: 'repeated', unitPrice: EXTRA_HOUR_PRICES_PIASTRES.repeated, subtotal: 300000, ...extra });
const request = (extra = {}) => new ExtraHoursRequest({
  student: oid(), term: oid(), requestedBy: oid(), items: [item()], totalHours: 3, totalAmount: 300000, ...extra,
});
const decided = { decision: 'approved', decisionNote: 'Eligible', decidedBy: oid(), decidedAt: new Date() };

test('extra-hours prices are integer piastres: EGP 1,000 repeated and EGP 800 new per hour', async () => {
  assert.deepEqual(EXTRA_HOUR_PRICES_PIASTRES, { repeated: 100000, new: 80000 });
});

test('ExtraHoursRequest (#83–#88, #95, #96)', async (t) => {
  await t.test('a new request is undecided, unsettled and valid', async () => {
    const doc = request();
    await assertValid(doc);
    assert.equal(doc.decision, null);
    assert.equal(doc.settlementOption, null);
    assert.equal(doc.activatedAt, null);
  });

  await t.test('needs at least one course, no duplicate courses, whole-number hours', async () => {
    await assertInvalid(request({ items: [], totalHours: 0, totalAmount: 0 }), 'items');
    const course = oid();
    await assertInvalid(request({ items: [item({ course }), item({ course })], totalHours: 6, totalAmount: 600000 }), 'items');
    await assertInvalid(request({ items: [item({ hours: 1.5, subtotal: 150000 })], totalHours: 1.5, totalAmount: 150000 }), 'items.0.hours');
    await assertInvalid(request({ items: [item({ kind: 'free' })] }), 'items.0.kind');
  });

  await t.test('subtotals and totals must add up', async () => {
    await assertInvalid(request({ items: [item({ subtotal: 1 })], totalAmount: 1 }), 'items');
    await assertInvalid(request({ totalHours: 4 }), 'totalHours');
    await assertInvalid(request({ totalAmount: 299999 }), 'totalAmount');
    await assertValid(request({ items: [item(), item({ hours: 2, kind: 'new', unitPrice: 80000, subtotal: 160000 })], totalHours: 5, totalAmount: 460000 }));
  });

  await t.test('a decision records who, when and a response note', async () => {
    await assertValid(request(decided));
    await assertInvalid(request({ ...decided, decidedBy: null }), 'decision');
    await assertInvalid(request({ ...decided, decisionNote: null }), 'decisionNote');
    await assertInvalid(request({ decision: 'pending' }), 'decision');
  });

  await t.test('only a pending request can be withdrawn', async () => {
    await assertValid(request({ withdrawnAt: new Date() }));
    await assertInvalid(request({ ...decided, withdrawnAt: new Date() }), 'withdrawnAt');
  });

  await t.test('settlement needs approval, and activation needs a settlement option', async () => {
    await assertInvalid(request({ settlementOption: 'payNow' }), 'settlementOption');
    await assertInvalid(request({ ...decided, settlementOption: 'cheque' }), 'settlementOption');
    await assertValid(request({ ...decided, settlementOption: 'deferred', activatedAt: new Date() }));
    await assertInvalid(request({ ...decided, activatedAt: new Date() }), 'activatedAt');
  });

  await t.test('only an approved request can be cancelled, and by a named staff member', async () => {
    await assertInvalid(request({ cancelledAt: new Date(), cancelledBy: oid() }), 'cancelledAt');
    await assertInvalid(request({ ...decided, cancelledAt: new Date() }), 'cancelledAt');
    await assertValid(request({ ...decided, cancelledAt: new Date(), cancelledBy: oid(), cancelReason: 'Student left' }));
  });

  await t.test('one open request per student and term', async () => {
    const [, options] = ExtraHoursRequest.schema.indexes().find(([spec]) => JSON.stringify(spec) === JSON.stringify({ student: 1, term: 1 }));
    assert.equal(options.unique, true);
    assert.deepEqual(options.partialFilterExpression, { decision: { $type: 'null' }, withdrawnAt: { $type: 'null' } });
  });
});

const payment = (extra = {}) => new ExtraHoursPayment({ request: oid(), student: oid(), attempt: 1, method: 'gateway', amount: 300000, ...extra });

test('ExtraHoursPayment (#91, #93, #94)', async (t) => {
  await t.test('starts pending; amounts are positive whole piastres', async () => {
    await assertValid(payment());
    assert.equal(payment().status, 'pending');
    await assertInvalid(payment({ amount: 0 }), 'amount');
    await assertInvalid(payment({ amount: 10.5 }), 'amount');
    await assertInvalid(payment({ attempt: 0 }), 'attempt');
  });

  await t.test('only wallet and gateway methods and the four attempt statuses', async () => {
    await assertInvalid(payment({ method: 'cash' }), 'method');
    await assertInvalid(payment({ status: 'refunded' }), 'status');
  });

  await t.test('a successful payment needs a reference and a finish time', async () => {
    await assertInvalid(payment({ status: 'succeeded', completedAt: new Date() }), 'reference');
    await assertInvalid(payment({ status: 'succeeded', reference: 'GW-1' }), 'completedAt');
    await assertValid(payment({ status: 'succeeded', reference: 'GW-1', completedAt: new Date() }));
    await assertValid(payment({ status: 'failed', completedAt: new Date() }));
  });

  await t.test('wallet payments reference their wallet transaction; gateway payments never do', async () => {
    await assertInvalid(payment({ method: 'wallet', status: 'succeeded', reference: 'W-1', completedAt: new Date() }), 'walletTransaction');
    await assertValid(payment({ method: 'wallet', status: 'succeeded', reference: 'W-1', completedAt: new Date(), walletTransaction: oid() }));
    await assertInvalid(payment({ walletTransaction: oid() }), 'walletTransaction');
  });

  await t.test('no card data fields exist on the model', async () => {
    for (const field of ['cardNumber', 'cvv', 'password', 'pan']) assert.equal(ExtraHoursPayment.schema.path(field), undefined);
  });

  await t.test('unique attempt per request, and at most one succeeded payment per request', async () => {
    const indexes = ExtraHoursPayment.schema.indexes();
    assert.ok(indexes.find(([spec, o]) => JSON.stringify(spec) === JSON.stringify({ request: 1, attempt: 1 }) && o.unique));
    const paid = indexes.find(([spec, o]) => JSON.stringify(spec) === JSON.stringify({ request: 1 }) && o.unique);
    assert.deepEqual(paid[1].partialFilterExpression, { status: 'succeeded' });
  });
});

const charge = (extra = {}) => new DeferredCharge({
  request: oid(), student: oid(), amount: 300000, installment: { label: 'Spring 2026 installment 2', dueDate: new Date() },
  reference: 'DEF-1', confirmedAt: new Date(), ...extra,
});

test('DeferredCharge (#92, #94, #102)', async (t) => {
  await t.test('is outstanding by default and needs installment, reference and whole-piastre amount', async () => {
    await assertValid(charge());
    assert.equal(charge().status, 'outstanding');
    await assertInvalid(new DeferredCharge({}), 'request', 'student', 'amount', 'installment.label', 'installment.dueDate', 'reference', 'confirmedAt');
    await assertInvalid(charge({ amount: 1.5 }), 'amount');
  });

  await t.test('a cancelled charge records when; it is never deleted', async () => {
    await assertInvalid(charge({ status: 'cancelled' }), 'cancelledAt');
    await assertValid(charge({ status: 'cancelled', cancelledAt: new Date() }));
    await assertInvalid(charge({ status: 'paid' }), 'status');
  });

  await t.test('a request has one live deferred charge and references are unique', async () => {
    const live = DeferredCharge.schema.indexes().find(([spec]) => JSON.stringify(spec) === JSON.stringify({ request: 1 }));
    assert.deepEqual(live[1].partialFilterExpression, { status: 'outstanding' });
    assert.equal(DeferredCharge.schema.path('reference').options.unique, true);
  });
});

const reversal = (extra = {}) => new ExtraHoursReversal({ request: oid(), student: oid(), performedBy: oid(), amount: 300000, ...extra });

test('ExtraHoursReversal (#102)', async (t) => {
  await t.test('a refund reverses one payment and credits the wallet', async () => {
    await assertValid(reversal({ kind: 'refund', payment: oid(), walletTransaction: oid() }));
    await assertInvalid(reversal({ kind: 'refund', payment: oid() }), 'kind');
    await assertInvalid(reversal({ kind: 'refund', walletTransaction: oid() }), 'kind');
    await assertInvalid(reversal({ kind: 'refund', payment: oid(), walletTransaction: oid(), deferredCharge: oid() }), 'kind');
  });

  await t.test('cancelling a deferred charge never credits the wallet', async () => {
    await assertValid(reversal({ kind: 'deferredCancellation', deferredCharge: oid() }));
    await assertInvalid(reversal({ kind: 'deferredCancellation' }), 'kind');
    await assertInvalid(reversal({ kind: 'deferredCancellation', deferredCharge: oid(), walletTransaction: oid() }), 'kind');
    await assertInvalid(reversal({ kind: 'deferredCancellation', deferredCharge: oid(), payment: oid() }), 'kind');
  });

  await t.test('requires the request, student, staff member and amount; kind is restricted', async () => {
    assert.ok((await invalidPaths(new ExtraHoursReversal({}))).includes('performedBy'));
    await assertInvalid(reversal({ kind: 'writeOff' }), 'kind');
  });

  await t.test('a payment or deferred charge can be reversed only once, and the history is append-only', async () => {
    const indexes = ExtraHoursReversal.schema.indexes();
    for (const field of ['payment', 'deferredCharge']) {
      const found = indexes.find(([spec, o]) => JSON.stringify(spec) === JSON.stringify({ [field]: 1 }) && o.unique);
      assert.ok(found, `${field} must be unique`);
    }
    assert.equal(ExtraHoursReversal.schema.options.timestamps.updatedAt, false);
  });
});
