import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { financeIds, extraHoursFinanceFixture } from './helpers/extraHoursFinanceFixture.js';

test('Stories 98 and 99 list and search extra-hours financial records', async (t) => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-finance-list-test-secret';
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  });
  await once(server, 'listening');

  const state = extraHoursFinanceFixture(t);
  async function get(search = '', authenticated = true, filters = {}) {
    const query = new URLSearchParams({ search, ...filters });
    const headers = authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {};
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours/finance/records?${query}`, { headers });
    return { status: response.status, ...await response.json() };
  }

  await t.test('only cancelled approved requests offer reversal actions in the list', async () => {
    for (const cancelledAt of [null, new Date()]) {
      state.request.cancelledAt = cancelledAt;
      const { data } = await get();
      assert.equal(data.find(row => row.id === financeIds.payment).canRefund, Boolean(cancelledAt));
      assert.equal(data.find(row => row.id === financeIds.charge).canCancel, Boolean(cancelledAt));
      assert.equal(data.find(row => row.id === financeIds.refundedPayment).canRefund, false);
    }
    state.request.cancelledAt = null;
  });

  await t.test('both staff roles see payment and installment records in date order', async () => {
    for (const role of ['coordinator', 'admin']) {
      state.actor.role = role;
      const response = await get();
      assert.equal(response.status, 200);
      const { data } = response;
      assert.deepEqual(data.map(({ id, type, settlementOption, reference, amount, date, status }) =>
        ({ id, type, settlementOption, reference, amount, date, status })), [
        { id: financeIds.refundedPayment, type: 'payment', settlementOption: 'gateway',
          reference: state.refundedPayment.reference, amount: 200000, date: '2026-10-22T10:00:00.000Z', status: 'refunded' },
        { id: financeIds.payment, type: 'payment', settlementOption: 'wallet',
          reference: state.payment.reference, amount: 320000, date: '2026-10-22T09:00:00.000Z', status: 'succeeded' },
        { id: financeIds.charge, type: 'deferred', settlementOption: 'deferred',
          reference: state.charge.reference, amount: 320000, date: '2026-10-22T09:00:00.000Z', status: 'outstanding' },
      ]);
      for (const record of data) {
        assert.equal(record.requestId, financeIds.request);
        assert.equal(record.student.studentId, state.profile.studentId);
        assert.equal(record.student.fullName, state.student.fullName);
        assert.equal(record.amountEgp, record.amount / 100);
      }
    }
  });

  await t.test('all four identifiers are searchable for both staff roles', async () => {
    const all = [financeIds.refundedPayment, financeIds.payment, financeIds.charge];
    const cases = [
      [' 64-12345 ', all],
      [financeIds.request, all],
      [state.payment.reference.toLowerCase(), [financeIds.payment]],
      [state.charge.reference.toLowerCase(), [financeIds.charge]],
      ['no-such-reference', []],
      ['.*', []],
    ];
    for (const role of ['coordinator', 'admin']) {
      state.actor.role = role;
      for (const [search, expected] of cases) {
        const response = await get(search);
        assert.equal(response.status, 200, search);
        assert.deepEqual(response.data.map(({ id }) => id), expected, search);
      }
    }
  });

  await t.test('the settlement option filter keeps only records settled that way', async () => {
    const cases = [
      ['wallet', [financeIds.payment]],
      ['gateway', [financeIds.refundedPayment]],
      ['deferred', [financeIds.charge]],
      ['', [financeIds.refundedPayment, financeIds.payment, financeIds.charge]],
    ];
    state.actor.role = 'coordinator';
    for (const [settlementOption, expected] of cases) {
      const response = await get('', true, { settlementOption });
      assert.equal(response.status, 200, settlementOption);
      assert.deepEqual(response.data.map(({ id }) => id), expected, settlementOption);
    }
    assert.equal((await get('', true, { settlementOption: 'cash' })).status, 400);
  });

  await t.test('anonymous callers, Advisors and students cannot list or search', async () => {
    assert.equal((await get('', false)).status, 401);
    for (const role of ['advisor', 'student']) {
      state.actor.role = role;
      assert.equal((await get()).status, 403);
      assert.equal((await get(state.payment.reference)).status, 403);
    }
  });
});
