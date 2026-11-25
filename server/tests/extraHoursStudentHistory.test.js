import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { DeferredCharge } from '../src/models/DeferredCharge.js';
import { ExtraHoursPayment } from '../src/models/ExtraHoursPayment.js';
import { ExtraHoursReversal } from '../src/models/ExtraHoursReversal.js';
import { signSessionToken } from '../src/services/session.service.js';
import { settlementFixture } from './helpers/settlementFixture.js';
import { ids } from './helpers/templateFixture.js';

const date = (day) => `2026-11-${day}T10:00:00.000Z`;
function payment(id, status, { day, attempt = 1, student = ids.user, method = 'gateway' }) {
  return { _id: id, student, request: ids.template, status, method, attempt, amount: 160000,
    createdAt: date('11'), completedAt: status === 'pending' ? null : date(day),
    reference: 'provider_reference', walletTransaction: ids.offering };
}
function charge(id, status, { day, student = ids.user }) {
  return { _id: id, student, request: ids.template, status, amount: 300000, confirmedAt: date(day),
    installment: { label: 'Next university installment', dueDate: new Date('2027-01-10T00:00:00Z') } };
}

function fixture(t) {
  const state = settlementFixture(t);
  state.payments = [];
  state.charges = [];
  state.reversals = [];
  state.historyReads = [];
  for (const [model, key] of [[ExtraHoursPayment, 'payments'], [DeferredCharge, 'charges'], [ExtraHoursReversal, 'reversals']]) {
    t.mock.method(model, 'find', (filter) => {
      state.historyReads.push({ key, filter });
      return { select: () => ({ lean: async () => structuredClone(state[key].filter((row) =>
        row.student === filter.student && (!filter.$or || filter.$or.some((condition) => {
          const [field, { $in }] = Object.entries(condition)[0];
          return $in.includes(row[field]);
        })))) }) };
    });
  }
  return state;
}

test('Story 97 advising student payment and deferred-charge history', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-extra-hours-history';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  async function history({ query = '', authenticated = true } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours/me/history${query}`, {
      headers: authenticated ? { Cookie: `session=${signSessionToken(ids.user)}` } : {},
    });
    return { status: response.status, cacheControl: response.headers.get('cache-control'), ...await response.json() };
  }

  await t.test('keeps every attempt and applies refund and cancellation to the exact record', async (t) => {
    const s = fixture(t);
    s.payments.push(
      payment('failed', 'failed', { day: '12' }),
      payment('cancelled', 'cancelled', { day: '13', attempt: 2 }),
      payment('paid-retry', 'succeeded', { day: '14', attempt: 3 }),
      payment('refunded', 'succeeded', { day: '15', method: 'wallet' }),
      payment('pending', 'pending', {}),
      payment('foreign', 'succeeded', { day: '18', student: ids.other }),
    );
    s.charges.push(
      charge('outstanding', 'outstanding', { day: '16' }),
      charge('cancelled-charge', 'cancelled', { day: '17' }),
      charge('foreign-charge', 'outstanding', { day: '18', student: ids.other }),
    );
    s.reversals.push(
      { student: ids.user, payment: 'refunded' },
      { student: ids.user, deferredCharge: 'cancelled-charge' },
      { student: ids.other, payment: 'paid-retry' },
    );
    const before = structuredClone([s.payments, s.charges, s.reversals]);
    const response = await history();
    assert.equal(response.status, 200);
    assert.equal(response.cacheControl, 'no-store');
    const { records, currency, minorUnitFactor } = response.data;
    assert.equal(currency, 'EGP');
    assert.equal(minorUnitFactor, 100);
    assert.deepEqual(records.map(({ id, settlementOption, status }) => [id, settlementOption, status]), [
      ['cancelled-charge', 'deferred', 'cancelled'],
      ['outstanding', 'deferred', 'outstanding'],
      ['refunded', 'payNow', 'refunded'],
      ['paid-retry', 'payNow', 'succeeded'],
      ['cancelled', 'payNow', 'cancelled'],
      ['failed', 'payNow', 'failed'],
      ['pending', 'payNow', 'pending'],
    ]);
    assert.deepEqual(records[1], { id: 'outstanding', settlementOption: 'deferred', status: 'outstanding',
      amount: 300000, date: date('16'), installment: { label: 'Next university installment', dueDate: '2027-01-10' } });
    assert.deepEqual(records[3], { id: 'paid-retry', settlementOption: 'payNow', status: 'succeeded',
      amount: 160000, date: date('14'), method: 'gateway', attempt: 3 });
    assert.equal(records.at(-1).date, date('11'));
    assert.ok(s.historyReads.every(({ filter }) => filter.student === ids.user));
    assert.deepEqual([s.payments, s.charges, s.reversals], before);
    assert.equal(s.updates.length, 0);
  });

  await t.test('details expose only owned records and no staff actions', async (t) => {
    const s = fixture(t);
    const records = [
      [ExtraHoursPayment, 'payment', payment(ids.template, 'succeeded', { day: '14' })],
      [DeferredCharge, 'deferred', charge(ids.offering, 'outstanding', { day: '16' })],
    ];
    const query = (value) => ({
      populate() { return this; },
      lean: async () => value,
    });
    t.mock.method(ExtraHoursReversal, 'findOne', () => query(null));
    for (const [Model, type, record] of records) {
      t.mock.method(Model, 'findOne', (filter) => {
        assert.equal(filter.student, ids.user);
        return query(filter._id === record._id
          ? { ...record, student: { _id: record.student }, request: null, walletTransaction: null }
          : null);
      });
      const response = await history({ query: `/${type}/${record._id}` });
      assert.equal(response.status, 200);
      assert.equal(response.cacheControl, 'no-store');
      assert.equal(response.data.id, record._id);
      assert.equal(response.data.canRefund, false);
      assert.equal(response.data.canCancel, false);
      assert.equal((await history({ query: `/${type}/${ids.other}` })).status, 404);
    }
  });

  await t.test('a settlement choice alone does not create a history entry', async (t) => {
    const s = fixture(t);
    s.requests[0].settlementOption = 'deferred';
    assert.deepEqual((await history()).data.records, []);
    assert.deepEqual(s.historyReads.map(({ key }) => key), ['payments', 'charges']);
  });

  await t.test('rejects unauthenticated, non-advising, and caller-supplied ownership before reading records', async (t) => {
    const s = fixture(t);
    assert.equal((await history({ authenticated: false })).status, 401);
    assert.equal((await history({ query: `?student=${ids.other}` })).status, 400);
    s.profile.studentType = 'normal';
    assert.equal((await history()).status, 403);
    s.role = 'coordinator';
    assert.equal((await history()).status, 403);
    s.role = 'student';
    s.active = false;
    assert.equal((await history()).status, 401);
    assert.equal(s.historyReads.length, 0);
  });
});
