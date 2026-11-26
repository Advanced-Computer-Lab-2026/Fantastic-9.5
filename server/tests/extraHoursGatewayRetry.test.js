import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { extraHoursPaymentFixture } from './helpers/extraHoursPaymentFixture.js';
import { ids } from './helpers/templateFixture.js';

test('Story 93 Stripe sandbox retries (isolated database and gateway)', async (t) => {
  const env = { JWT_SECRET: 'isolated-gateway-retry', STRIPE_TEST_SECRET_KEY: 'sk_test_fixture',
    STRIPE_TEST_WEBHOOK_SECRET: 'whsec_fixture', CLIENT_URL: 'http://localhost:5173' };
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
  const path = `/${ids.template}/payment`;
  async function request(url, { method = 'GET', body, auth = true, signature } = {}) {
    const response = await fetch(base + url, { method, headers: {
      ...(auth ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(signature ? { 'Stripe-Signature': signature } : {}),
    }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: response.status, ...await response.json() };
  }
  const start = (method = 'gateway') => request(path, { method: 'POST', body: { method, expectedVersion: 1 } });
  const cancel = (expectedAttempt = 1) => request(path + '/cancel', { method: 'POST', body: { expectedAttempt } });
  const retry = (extra = {}, auth = true) => request(path + '/retry', { method: 'POST', auth,
    body: { expectedAttempt: 1, expectedVersion: 2, ...extra } });
  const check = () => request(path + '/check', { method: 'POST' });
  const checkout = (s, index = 0) => [...s.checkouts.values()][index];
  const webhook = (object, type) => {
    const body = JSON.stringify({ type, livemode: false, data: { object } });
    const time = Math.floor(Date.now() / 1000);
    const hash = createHmac('sha256', env.STRIPE_TEST_WEBHOOK_SECRET).update(`${time}.${body}`).digest('hex');
    return request('/stripe/webhook', { method: 'POST', body, auth: false, signature: `t=${time},v1=${hash}` });
  };
  const creations = (s) => s.calls.filter(({ url, options }) => options.method === 'POST' && !url.endsWith('/expire'));

  await t.test('a declined card stays resumable until Stripe closes it; concurrent retries share the next attempt', async (t) => {
    const s = extraHoursPaymentFixture(t);
    assert.equal((await start()).status, 200);
    const first = checkout(s);
    first.payment_intent = { status: 'requires_payment_method', amount_received: 0, last_payment_error: { code: 'card_declined' } };
    const pending = (await check()).data;
    assert.equal(pending.canResume, true);
    assert.equal(pending.canRetry, false);
    assert.equal((await retry()).status, 409);
    const closed = await cancel();
    assert.equal(closed.status, 200);
    assert.deepEqual(closed.data.payment, { id: String(s.db.payments[0]._id), method: 'gateway', status: 'failed', attempt: 1 });
    assert.equal(closed.data.canRetry, true);
    assert.equal(first.status, 'expired');
    const prior = structuredClone(s.db.payments[0]);
    const results = await Promise.all([retry(), retry()]);
    for (const result of results) assert.equal(result.status, 200, JSON.stringify(result));
    assert.equal(results[0].data.checkoutUrl, results[1].data.checkoutUrl);
    assert.notEqual(checkout(s, 1).id, first.id);
    assert.equal(s.db.payments.length, 2);
    assert.deepEqual(s.db.payments[0], prior);
    assert.ok(prior.completedAt);
    assert.equal(s.db.payments[1].attempt, 2);
    assert.equal(s.db.payments[1].amount, s.db.requests[0].totalAmount);
    assert.equal(s.db.requests[0].__v, 3);
    const keys = creations(s).map(({ options }) => options.headers['Idempotency-Key']);
    assert.equal(new Set(keys).size, 2);
    assert.equal(s.db.requests[0].activatedAt, null);
    assert.equal(s.db.schedules[0].entries.length, 1);
    assert.equal(s.db.wallets[0].balance, 162500);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('retrying an expired checkout applies only the new successful payment and retains the old record', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start();
    const first = Object.assign(checkout(s), { status: 'expired' });
    assert.equal((await webhook(first, 'checkout.session.expired')).status, 200);
    assert.equal((await request(path)).data.canRetry, true);
    const prior = structuredClone(s.db.payments[0]);
    assert.equal(prior.status, 'cancelled');
    assert.equal((await retry()).status, 200);
    assert.equal((await cancel()).status, 409, 'a stale cancel cannot close attempt 2');
    assert.equal((await webhook(first, 'checkout.session.expired')).status, 200);
    assert.equal((await request(path)).data.payment.attempt, 2);
    assert.equal(s.db.requests[0].activatedAt, null);
    const second = Object.assign(checkout(s, 1), { status: 'complete', payment_status: 'paid' });
    assert.equal((await webhook(second, 'checkout.session.completed')).status, 200);
    assert.equal((await webhook(second, 'checkout.session.completed')).status, 200);
    assert.equal((await check()).data.activated, true);
    assert.equal((await retry({ expectedAttempt: 2, expectedVersion: 4 })).status, 409);
    assert.deepEqual(s.db.payments[0], prior);
    assert.equal(s.db.payments[1].status, 'succeeded');
    assert.equal(s.db.schedules[0].entries.length, 2);
    assert.equal(s.db.wallets[0].balance, 162500);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('recovers a lost expiration response and treats repeated cancellation as harmless', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start();
    s.expireResponseLost = true;
    const first = await cancel();
    assert.equal(first.status, 200);
    assert.equal(first.data.payment.status, 'cancelled');
    const calls = s.calls.length;
    assert.equal((await cancel()).data.payment.status, 'cancelled');
    assert.equal(s.calls.length, calls);
    assert.equal(s.db.payments.length, 1);
  });

  await t.test('a concurrent Stripe success beats cancellation and prevents retry', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start();
    s.beforeExpire = (open) => Object.assign(open, { status: 'complete', payment_status: 'paid' });
    const result = await cancel();
    assert.equal(result.status, 200);
    assert.equal(result.data.payment.status, 'succeeded');
    assert.equal(result.data.activated, true);
    assert.equal((await retry()).status, 409);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('a terminal unpaid failure can retry, but a payment still processing cannot', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start();
    const first = Object.assign(checkout(s), { status: 'complete',
      payment_intent: { status: 'processing', amount_received: 0 } });
    const pending = (await check()).data;
    assert.equal(pending.payment.status, 'pending');
    assert.equal(pending.canCancel, false);
    assert.equal(pending.canRetry, false);
    assert.equal((await retry()).status, 409);
    first.payment_intent.status = 'canceled';
    assert.equal((await check()).data.payment.status, 'failed');
    assert.equal((await retry()).status, 200);
    assert.equal(s.db.payments.length, 2);
  });

  await t.test('a lost retry response resumes attempt 2; replay after it closes cannot create attempt 3', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start(); await cancel();
    s.returnUnknown = true;
    assert.equal((await retry()).status, 502);
    s.returnUnknown = false;
    assert.equal((await retry()).status, 200);
    const keys = creations(s).map(({ options }) => options.headers['Idempotency-Key']);
    assert.deepEqual(keys.slice(1), [keys[1], keys[1]]);
    assert.notEqual(keys[0], keys[1]);
    assert.equal((await cancel(2)).status, 200);
    assert.equal((await retry()).status, 409);
    assert.equal((await retry({ expectedAttempt: 2, expectedVersion: 3 })).status, 200);
    assert.deepEqual(s.db.payments.map(({ attempt }) => attempt), [1, 2, 3]);
  });

  await t.test('retry and cancellation reject foreign, stale, invalid and non-gateway requests', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await start(); await cancel();
    const calls = s.calls.length;
    assert.equal((await retry({}, false)).status, 401);
    s.role = 'advisor'; assert.equal((await retry()).status, 403); s.role = 'student';
    s.db.profiles[0].studentType = 'normal'; assert.equal((await cancel()).status, 403);
    s.db.profiles[0].studentType = 'advising';
    s.db.requests[0].student = ids.other;
    assert.equal((await retry()).status, 404);
    assert.equal((await cancel()).status, 404);
    s.db.requests[0].student = ids.user;
    assert.equal((await retry({ expectedAttempt: '1' })).status, 400);
    assert.equal((await retry({ amount: 1 })).status, 400);
    assert.equal((await retry({ expectedVersion: 1 })).status, 409);
    s.db.requests[0].settlementOption = 'deferred'; assert.equal((await retry()).status, 409);
    s.db.requests[0].settlementOption = 'payNow';
    s.db.requests[0].cancelledAt = new Date().toISOString(); assert.equal((await retry()).status, 409);
    s.db.requests[0].cancelledAt = null;
    s.db.payments[0].method = 'wallet';
    assert.equal((await retry()).status, 409);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.calls.length, calls);
  });
});
