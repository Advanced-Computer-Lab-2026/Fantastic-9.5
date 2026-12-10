import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { signSessionToken } from '../src/services/session.service.js';
import { financeIds, extraHoursFinanceFixture } from './helpers/extraHoursFinanceFixture.js';

test('User story 101 extra-hours financial record details (isolated read-only mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-finance-details-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });

  function requestFactory(state, { recordType = 'payment', recordId = financeIds.payment, query = '', authenticated = true } = {}) {
    return async () => {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/api/extra-hours/finance/records/${recordType}/${recordId}${query}`,
        { headers: { 'Content-Type': 'application/json',
          ...(authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {}) } });
      return { status: response.status, ...await response.json() };
    };
  }

  await t.test('a Coordinator opens the complete details of a payment', async (t) => {
    const s = extraHoursFinanceFixture(t);
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    const d = r.data;
    assert.equal(d.id, financeIds.payment);
    assert.equal(d.type, 'payment');
    assert.equal(d.reference, 'PAY-2026-000001');
    assert.equal(d.amount, 320000);
    assert.equal(d.amountEgp, 3200);
    assert.equal(d.status, 'succeeded');
    assert.equal(d.rawStatus, 'succeeded');
    assert.equal(d.method, 'wallet');
    assert.equal(d.settlementOption, 'wallet');
    assert.equal(d.student.studentId, '64-12345');
    assert.equal(d.student.fullName, 'Omar Khaled');
    assert.equal(d.term.academicYear, '2026/2027');
    assert.equal(d.payment.attempt, 1);
    assert.equal(d.payment.walletTransaction.id, financeIds.walletTransaction);
    assert.equal(d.payment.walletTransaction.amountEgp, 3200);
    assert.equal(d.deferred, null);
    assert.equal(d.reversal, null);
    assert.equal(d.canRefund, false, 'the approved request is still active');
    assert.equal(d.canCancel, false);
  });

  await t.test('the request behind the record shows its items, prices and staff', async (t) => {
    const s = extraHoursFinanceFixture(t);
    const r = await requestFactory(s)();
    const request = r.data.request;
    assert.equal(request.id, financeIds.request);
    assert.equal(request.totalHours, 4);
    assert.equal(request.totalAmountEgp, 3200);
    assert.equal(request.decision, 'approved');
    assert.equal(request.decisionNote, 'Approved for the retake.');
    assert.equal(request.requestedBy.fullName, 'Amr Talaat');
    assert.equal(request.requestedBy.email, 'amr.talaat@guc.edu.eg');
    assert.equal(request.decidedBy.fullName, 'Mona Saleh');
    assert.ok(request.decidedAt);
    assert.deepEqual(request.items.map((item) => item.code), ['CSEN 301', 'MATH 301']);
    assert.deepEqual(request.items.map((item) => item.hours), [2, 2]);
    assert.deepEqual(request.items.map((item) => item.kind), ['repeated', 'new']);
    assert.deepEqual(request.items.map((item) => item.unitPriceEgp), [1000, 800]);
    assert.deepEqual(request.items.map((item) => item.subtotalEgp), [2000, 1600]);
  });

  await t.test('an Administrator opens the same record', async (t) => {
    const s = extraHoursFinanceFixture(t);
    s.actor = { _id: financeIds.coordinator, role: 'admin' };
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.equal(r.data.id, financeIds.payment);
  });

  await t.test('a deferred charge shows its installment and the cancellation state', async (t) => {
    const s = extraHoursFinanceFixture(t);
    s.request.cancelledAt = new Date();
    const r = await requestFactory(s, { recordType: 'deferred', recordId: financeIds.charge })();
    assert.equal(r.status, 200);
    assert.equal(r.data.type, 'deferred');
    assert.equal(r.data.reference, 'DEF-2026-000001');
    assert.equal(r.data.status, 'outstanding');
    assert.equal(r.data.method, 'deferred');
    assert.equal(r.data.deferred.installment.label, 'Winter 2026/2027 - Installment 2');
    assert.equal(r.data.deferred.installment.dueDate, '2026-11-15T00:00:00.000Z');
    assert.ok(r.data.deferred.confirmedAt);
    assert.equal(r.data.deferred.cancelledAt, null);
    assert.equal(r.data.payment, null);
    assert.equal(r.data.canCancel, true);
    assert.equal(r.data.canRefund, false);
    assert.equal(s.populates.includes('walletTransaction'), false,
      'a deferred charge has no wallet transaction to populate');
    assert.ok(s.populates.includes('request'), 'the request behind the record is populated');
  });

  await t.test('the reversal endpoint refuses an active approval before touching its settlement', async (t) => {
    const s = extraHoursFinanceFixture(t);
    const session = { startTransaction() {}, abortTransaction: t.mock.fn(), endSession() {} };
    t.mock.method(mongoose, 'startSession', async () => session);
    t.mock.method(ExtraHoursRequest, 'findById', () => ({ session: async () => s.request }));
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/extra-hours/finance/${financeIds.request}/refund-or-cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(s.actor._id)}` },
        body: JSON.stringify({ recordId: financeIds.payment, reason: 'Review' }),
      });
    assert.equal(response.status, 409);
    assert.match((await response.json()).error.message, /cancel the approved/i);
    assert.equal(s.request.cancelledAt, null);
    assert.equal(session.abortTransaction.mock.callCount(), 1);
  });

  await t.test('a refunded payment shows the reversal and cannot be refunded again', async (t) => {
    const s = extraHoursFinanceFixture(t);
    const r = await requestFactory(s, { recordId: financeIds.refundedPayment })();
    assert.equal(r.status, 200);
    assert.equal(r.data.rawStatus, 'succeeded');
    assert.equal(r.data.status, 'refunded', 'the reversal is applied to the derived status');
    assert.equal(r.data.reversal.kind, 'refund');
    assert.equal(r.data.reversal.amountEgp, 2000);
    assert.equal(r.data.reversal.performedBy.fullName, 'Mona Saleh');
    assert.equal(r.data.reversal.reason, 'Cancelled by administrator/coordinator');
    assert.ok(r.data.reversal.date);
    assert.equal(r.data.canRefund, false);
  });

  await t.test('never returns credentials, hashes or card data', async (t) => {
    const s = extraHoursFinanceFixture(t);
    const body = JSON.stringify((await requestFactory(s)()).data);
    assert.equal(body.includes('password'), false);
    assert.equal(body.includes('passwordHash'), false);
    assert.equal(body.includes('card'), false);
    assert.equal(body.includes('secret'), false);
  });

  await t.test('advisors, students and anonymous callers are refused', async (t) => {
    const anonymous = extraHoursFinanceFixture(t);
    assert.equal((await requestFactory(anonymous, { authenticated: false })()).status, 401);
    for (const role of ['advisor', 'student']) {
      const staff = extraHoursFinanceFixture(t); staff.actor = { _id: financeIds.coordinator, role };
      assert.equal((await requestFactory(staff)()).status, 403);
    }
  });

  await t.test('missing, malformed and unsupported records are refused', async (t) => {
    const missing = extraHoursFinanceFixture(t);
    const r = await requestFactory(missing, { recordId: '800000000000000000000099' })();
    assert.equal(r.status, 404);
    assert.match(r.error.message, /could not be found/);

    const malformed = extraHoursFinanceFixture(t);
    assert.equal((await requestFactory(malformed, { recordId: 'not-an-id' })()).status, 400);

    const wrongType = extraHoursFinanceFixture(t);
    assert.equal((await requestFactory(wrongType, { recordType: 'wallet' })()).status, 400);

    const filtered = extraHoursFinanceFixture(t);
    assert.equal((await requestFactory(filtered, { query: `?student=${financeIds.student}` })()).status, 400);
  });
});
