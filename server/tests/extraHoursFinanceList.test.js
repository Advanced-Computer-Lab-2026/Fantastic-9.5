import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { financeIds, extraHoursFinanceFixture } from './helpers/extraHoursFinanceFixture.js';

test('Stories 98–100 list, search and filter extra-hours financial records', async (t) => {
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
  async function get(searchOrFilters = '', authenticated = true) {
    const filters = typeof searchOrFilters === 'string' ? { search: searchOrFilters } : searchOrFilters;
    const query = new URLSearchParams(filters);
    const headers = authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {};
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours/finance/records?${query}`, { headers });
    return { status: response.status, ...await response.json() };
  }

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

  await t.test('#100 settlement option and status filters narrow results for both staff roles', async () => {
    for (const role of ['coordinator', 'admin']) {
      state.actor.role = role;
      for (const [filters, expected] of [
        [{ settlementOption: 'wallet' }, [financeIds.payment]],
        [{ settlementOption: 'gateway' }, [financeIds.refundedPayment]],
        [{ settlementOption: 'deferred' }, [financeIds.charge]],
        [{ status: 'succeeded' }, [financeIds.payment]],
        [{ status: 'refunded' }, [financeIds.refundedPayment]],
        [{ status: 'outstanding' }, [financeIds.charge]],
        [{ settlementOption: 'wallet', status: 'succeeded', fromDate: '2026-10-22', toDate: '2026-10-22' },
          [financeIds.payment]],
      ]) {
        const response = await get(filters);
        assert.equal(response.status, 200);
        assert.deepEqual(response.data.map(({ id }) => id), expected, JSON.stringify(filters));
      }
    }
  });

  await t.test('#100 date range uses the displayed completion or confirmation date', async () => {
    state.payment.createdAt = new Date('2026-10-21T20:00:00.000Z');
    state.charge.createdAt = new Date('2026-10-21T20:00:00.000Z');
    const response = await get({ fromDate: '2026-10-22', toDate: '2026-10-22' });
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.map(({ id }) => id), [
      financeIds.refundedPayment, financeIds.payment, financeIds.charge,
    ]);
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
