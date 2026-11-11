import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { extraHoursPaymentFixture } from './helpers/extraHoursPaymentFixture.js';
import { ids } from './helpers/templateFixture.js';

test('Stories 90–94: settlement documents from the approved request through completion', async (t) => {
  const dueDate = '2099-06-15';
  const env = { JWT_SECRET: 'isolated-extra-hours-document', UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE: dueDate,
    STRIPE_TEST_SECRET_KEY: 'sk_test_fixture', STRIPE_TEST_WEBHOOK_SECRET: 'whsec_fixture', CLIENT_URL: 'http://localhost:5173' };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const base = `http://127.0.0.1:${server.address().port}/api/extra-hours`;
  const path = `/${ids.template}`;
  const expected = { requestId: ids.template, amount: 160000, currency: 'EGP', minorUnitFactor: 100 };
  async function request(url, { method = 'GET', body, user = ids.user } = {}) {
    const response = await fetch(base + url, { method, headers: {
      ...(user ? { Cookie: `session=${signSessionToken(user)}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, cacheControl: response.headers.get('Cache-Control'), ...await response.json() };
  }
  const document = (options) => request(path + '/document', options);
  const submit = (suffix, body) => request(path + suffix, { method: 'POST', body });
  const choose = (settlementOption) => request(path + '/settlement-choice', {
    method: 'PUT', body: { settlementOption, expectedVersion: 0 },
  });
  const start = (method) => submit('/payment', { method, expectedVersion: 1 });
  function fixture(t) {
    const state = extraHoursPaymentFixture(t);
    Object.assign(state.db.requests[0], { settlementOption: null, __v: 0 });
    return state;
  }
  async function assertNoDocument() {
    const response = await document();
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, { document: null });
  }

  await t.test('wallet receipt uses the actual debit and is read-only', async (t) => {
    const s = fixture(t);
    assert.equal((await request('/me')).data.requests[0].choiceStatus, 'Awaiting Payment Choice');
    await assertNoDocument();
    assert.equal((await choose('payNow')).data.request.choiceStatus, 'Awaiting Payment');
    await assertNoDocument();
    assert.equal(s.db.payments.length, 0);
    assert.equal(s.db.wallets[0].balance, 162500);
    assert.equal(s.db.requests[0].activatedAt, null);

    const paid = await start('wallet');
    assert.equal(paid.status, 200);
    assert.equal(paid.data.activated, true);
    assert.equal(paid.data.canStart, false);
    assert.equal(paid.data.version, 2);
    assert.equal(s.db.wallets[0].balance, 2500);
    assert.equal(s.db.schedules[0].entries.length, 2);
    assert.equal(s.db.charges.length, 0);
    s.db.requests[0].totalAmount = 90000;
    const before = structuredClone(s.db);
    const result = await document();
    assert.equal(result.cacheControl, 'no-store');
    assert.deepEqual(result.data.document, { ...expected, kind: 'paymentReceipt', method: 'wallet',
      reference: `wallet-${s.db.ledger[0]._id}`, completedAt: s.db.payments[0].completedAt });
    assert.deepEqual((await document()).data, result.data);
    assert.deepEqual(s.db, before);
    assert.equal(s.calls.length, 0);
  });

  await t.test('confirmed deferral keeps its original amount and installment and never appears as paid', async (t) => {
    const s = fixture(t);
    assert.equal((await choose('deferred')).data.request.choiceStatus, 'Awaiting Installment Confirmation');
    await assertNoDocument();
    const confirmation = await submit('/installment', { expectedVersion: 1, expectedDueDate: dueDate });
    assert.equal(confirmation.status, 200);
    assert.equal(confirmation.data.activated, true);
    assert.equal(s.db.schedules[0].entries.length, 2);
    s.db.requests[0].totalAmount = 90000;
    process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE = '2099-07-01';
    t.after(() => { process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE = dueDate; });
    const before = structuredClone(s.db);
    assert.deepEqual((await document()).data.document, { ...expected, kind: 'installmentConfirmation',
      reference: `installment-${ids.template}`, confirmedAt: s.db.charges[0].confirmedAt,
      installment: { label: 'Next university installment', dueDate } });
    assert.deepEqual(s.db, before);
    assert.equal(s.db.wallets[0].balance, 162500);
    assert.equal(s.db.ledger.length, 0);
    assert.equal(s.db.payments.length, 0);
    assert.equal(s.calls.length, 0);
    s.db.charges[0].status = 'cancelled';
    await assertNoDocument();
  });

  for (const priorStatus of ['failed', 'cancelled']) {
    await t.test(`gateway receipt belongs to the successful retry, not the ${priorStatus} attempt`, async (t) => {
      const s = fixture(t);
      assert.equal((await choose('payNow')).status, 200);
      assert.equal((await start('gateway')).status, 200);
      await assertNoDocument();
      if (priorStatus === 'failed') {
        const [checkout] = s.checkouts.values();
        checkout.payment_intent = { status: 'requires_payment_method', last_payment_error: { code: 'card_declined' } };
      }
      assert.equal((await submit('/payment/cancel', { expectedAttempt: 1 })).data.payment.status, priorStatus);
      await assertNoDocument();
      assert.equal((await submit('/payment/retry', { expectedVersion: 2, expectedAttempt: 1 })).data.payment.attempt, 2);
      await assertNoDocument();
      const [, second] = s.checkouts.values();
      Object.assign(second, { status: 'complete', payment_status: 'paid' });
      assert.equal((await submit('/payment/check')).data.activated, true);
      const before = structuredClone(s.db);
      const calls = s.calls.length;
      assert.deepEqual((await document()).data.document, { ...expected, kind: 'paymentReceipt', method: 'gateway',
        reference: second.id, completedAt: s.db.payments[1].completedAt });
      assert.equal(s.db.payments[0].status, priorStatus);
      assert.equal(s.db.ledger.length, 0);
      assert.deepEqual(s.db, before);
      assert.equal(s.calls.length, calls);
    });
  }

  await t.test('only the owning advising student can open the document', async (t) => {
    const s = fixture(t);
    assert.equal((await choose('payNow')).status, 200);
    assert.equal((await start('wallet')).status, 200);
    s.db.profiles.push({ user: ids.other, studentType: 'advising' });
    assert.equal((await document({ user: null })).status, 401);
    assert.equal((await document({ user: ids.other })).status, 404);
    assert.equal((await request('/invalid-id/document')).status, 400);
    s.db.profiles[0].studentType = 'normal';
    assert.equal((await document()).status, 403);
    s.role = 'coordinator';
    assert.equal((await document()).status, 403);
  });
});
