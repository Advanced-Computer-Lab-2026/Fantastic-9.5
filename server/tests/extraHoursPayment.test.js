import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { extraHoursPaymentFixture } from './helpers/extraHoursPaymentFixture.js';
import { ids } from './helpers/templateFixture.js';

test('Story 91 pay-now payments (isolated database and gateway)', async (t) => {
  const env = { JWT_SECRET: 'isolated-payment-fixture', STRIPE_TEST_SECRET_KEY: 'sk_test_fixture',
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
  async function request(path, { method = 'GET', data, auth = true, signature } = {}) {
    const response = await fetch(base + path, { method, headers: {
      ...(auth ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(signature ? { 'Stripe-Signature': signature } : {}),
    }, body: data === undefined ? undefined : typeof data === 'string' ? data : JSON.stringify(data) });
    return { status: response.status, ...await response.json() };
  }
  const path = `/${ids.template}/payment`;
  const pay = (method = 'wallet', extra = {}) => request(path, { method: 'POST', data: { method, expectedVersion: 1, ...extra } });
  const check = () => request(path + '/check', { method: 'POST' });
  const checkoutFor = (s) => [...s.checkouts.values()][0];
  const confirmAtStripe = (s) => Object.assign(checkoutFor(s), { status: 'complete', payment_status: 'paid' });
  const webhook = (checkout, { kind = 'checkout.session.completed', signed = true, time = Math.floor(Date.now() / 1000) } = {}) => {
    const body = JSON.stringify({ type: kind, livemode: false, data: { object: checkout } });
    const hash = createHmac('sha256', signed ? env.STRIPE_TEST_WEBHOOK_SECRET : 'invalid_fixture')
      .update(`${time}.${body}`).digest('hex');
    return request('/stripe/webhook', { method: 'POST', data: body, auth: false, signature: `t=${time},v1=${hash}` });
  };
  function expectDraftApplied(s) {
    assert.ok(s.db.requests[0].activatedAt);
    assert.equal(s.db.schedules[0].entries.length, 2);
    assert.equal(s.db.schedules[0].entries[0].lectureSlot, ids.lecture);
    assert.deepEqual(s.db.schedules[0].entries[1], { offering: ids.offering, extraHoursRequest: ids.template });
    assert.equal(s.db.schedules[0].__v, 5);
  }

  await t.test('requires an owned advising request and Pay now', async (t) => {
    const s = extraHoursPaymentFixture(t);
    assert.equal((await request(path, { auth: false })).status, 401);
    s.role = 'advisor'; assert.equal((await pay()).status, 403);
    s.role = 'student'; s.db.profiles[0].studentType = 'normal'; assert.equal((await request(path)).status, 403);
    s.db.profiles[0].studentType = 'advising';
    assert.equal((await request(`/${ids.offering}/payment`)).status, 404);
    s.db.requests[0].student = ids.other; assert.equal((await pay()).status, 404);
    s.db.requests[0].student = ids.user; s.db.requests[0].settlementOption = 'deferred';
    assert.equal((await pay()).status, 409);
    s.db.requests[0].settlementOption = 'payNow'; s.db.requests[0].decision = 'rejected';
    assert.equal((await pay()).status, 409);
    assert.equal(s.db.payments.length, 0);
  });

  await t.test('rejects client amounts, credentials, and stale approved versions', async (t) => {
    const s = extraHoursPaymentFixture(t);
    assert.equal((await pay('wallet', { amount: 1 })).status, 400);
    assert.equal((await pay('gateway', { cardNumber: 'fixture' })).status, 400);
    assert.equal((await pay('gateway', { cvv: 'fixture' })).status, 400);
    assert.equal((await pay('wallet', { expectedVersion: 0 })).status, 409);
    assert.equal(s.db.payments.length + s.db.ledger.length + s.calls.length, 0);
  });

  await t.test('shows the server amount and wallet balance; debits and activates only once', async (t) => {
    const s = extraHoursPaymentFixture(t);
    const options = await request(path);
    assert.equal(options.data.canStart, true);
    assert.equal(options.data.amount, 160000);
    assert.equal(options.data.balance, 162500);
    const results = await Promise.all([pay(), pay()]);
    for (const result of results) assert.equal(result.data?.activated, true, JSON.stringify(result));
    assert.equal(s.db.wallets[0].balance, 2500);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.db.ledger.length, 1);
    const [payment] = s.db.payments;
    const [debit] = s.db.ledger;
    assert.equal(payment.status, 'succeeded');
    assert.equal(payment.amount, 160000);
    assert.equal(payment.walletTransaction, debit._id);
    assert.equal(debit.type, 'paymentDebit');
    assert.equal(debit.balanceAfter, 2500);
    assert.deepEqual(debit.related, { kind: 'extraHoursPayment', item: payment._id });
    expectDraftApplied(s);
    assert.equal((await request(path)).data.canStart, false);
  });

  await t.test('low wallet balance and failed schedule write leave all records unchanged', async (t) => {
    const s = extraHoursPaymentFixture(t);
    s.db.wallets[0].balance = 159999;
    const before = structuredClone(s.db);
    assert.match((await pay()).error.message, /balance is too low/);
    assert.deepEqual(s.db, before);
    s.db.wallets[0].balance = 160000;
    s.failScheduleWrite = true;
    const funded = structuredClone(s.db);
    assert.match((await pay()).error.message, /schedule changed/);
    assert.deepEqual(s.db, funded);
    s.failScheduleWrite = false;
    assert.equal((await pay()).status, 200);
    assert.equal(s.db.wallets[0].balance, 0);
  });

  await t.test('an ineligible offering, finalized draft, or excessive load blocks payment before a debit', async (t) => {
    const s = extraHoursPaymentFixture(t);
    s.db.offerings[0].isPublished = false;
    assert.match((await pay()).error.message, /published offering/);
    s.db.offerings[0].isPublished = true;
    s.db.schedules[0].processedAt = new Date().toISOString();
    assert.match((await pay()).error.message, /already processed/);
    s.db.schedules[0].processedAt = null;
    s.db.offerings[1].course.creditHours = 34;
    assert.match((await pay()).error.message, /credit-hour limit/);
    assert.equal(s.db.payments.length + s.db.ledger.length, 0);
  });

  await t.test('sandbox setup uses the approved piastres, and no browser return alone activates hours', async (t) => {
    const s = extraHoursPaymentFixture(t);
    const result = await pay('gateway');
    assert.equal(result.status, 200, JSON.stringify(result));
    assert.match(result.data.checkoutUrl, /^https:\/\/checkout\.stripe\.com\//);
    const params = s.calls[0].options.body;
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '160000');
    assert.equal(params.get('line_items[0][price_data][currency]'), 'egp');
    assert.equal(params.get('success_url'), `http://localhost:5173/#extraHours/${ids.template}`);
    assert.equal((await check()).data.activated, false);
    assert.equal((await pay('gateway', { recordId: ids.other })).status, 409);
    assert.equal((await request(path + '/check', { method: 'POST', data: { recordId: ids.other } })).status, 409);
    assert.equal((await request(path + '/check', { method: 'POST', data: { recordId: String(s.db.payments[0]._id) } })).status, 200);
    assert.equal((await pay()).status, 409);
    assert.equal((await pay('gateway')).status, 200);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.calls.filter((call) => call.options.method === 'POST').length, 1);
    assert.equal(s.db.requests[0].activatedAt, null);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('signed webhook activates after trusted verification and is safe to repeat', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await pay('gateway');
    const checkout = confirmAtStripe(s);
    assert.equal((await webhook(checkout, { signed: false })).status, 400);
    assert.equal((await webhook(checkout, { time: 123 })).status, 400);
    assert.equal(s.db.requests[0].activatedAt, null);
    const first = await webhook(checkout);
    assert.equal(first.status, 200, JSON.stringify(first));
    assert.equal((await webhook(checkout)).status, 200);
    assert.equal((await check()).data.activated, true);
    expectDraftApplied(s);
    assert.equal(s.db.payments[0].status, 'succeeded');
    assert.equal(s.db.payments[0].reference, checkout.id);
    assert.equal(s.db.wallets[0].balance, 162500);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('wrong Stripe amount, currency, request or live mode cannot activate a payment', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await pay('gateway');
    const checkout = confirmAtStripe(s);
    for (const [key, value] of Object.entries({ amount_total: 1, currency: 'usd', livemode: true,
      metadata: { extra_hours_request: ids.offering } })) {
      const original = checkout[key]; checkout[key] = value;
      assert.equal((await check()).status, 502);
      checkout[key] = original;
    }
    assert.equal(s.db.requests[0].activatedAt, null);
    assert.equal(s.db.payments[0].status, 'pending');
  });

  await t.test('verified payment survives blocked activation and can be applied without paying twice', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await pay('gateway'); confirmAtStripe(s);
    s.db.offerings[0].isPublished = false;
    const blocked = await check();
    assert.equal(blocked.data.payment.status, 'succeeded');
    assert.equal(blocked.data.activated, false);
    assert.match(blocked.data.activationIssue, /published offering/);
    assert.equal((await pay()).data.canStart, false);
    s.db.offerings[0].isPublished = true;
    assert.equal((await check()).data.activated, true);
    expectDraftApplied(s);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.db.ledger.length, 0);
  });

  await t.test('a lost checkout response is recovered with the same Stripe idempotency key', async (t) => {
    const s = extraHoursPaymentFixture(t);
    s.returnUnknown = true;
    assert.equal((await pay('gateway')).status, 502);
    s.returnUnknown = false;
    assert.equal((await pay('gateway')).status, 200);
    assert.equal(s.db.payments.length, 1);
    assert.equal(s.checkouts.size, 1);
    assert.equal(s.calls[0].options.headers['Idempotency-Key'], s.calls[1].options.headers['Idempotency-Key']);
  });

  await t.test('expiry records cancellation without activation or a fresh attempt', async (t) => {
    const s = extraHoursPaymentFixture(t);
    await pay('gateway');
    const checkout = Object.assign(checkoutFor(s), { status: 'expired' });
    assert.equal((await webhook(checkout, { kind: 'checkout.session.expired' })).status, 200);
    assert.equal((await check()).data.payment.status, 'cancelled');
    assert.equal((await pay('gateway')).status, 409);
    assert.equal(s.db.requests[0].activatedAt, null);
  });

  await t.test('live keys are refused without a Stripe call or an attempt', async (t) => {
    const s = extraHoursPaymentFixture(t);
    process.env.STRIPE_TEST_SECRET_KEY = 'sk_live_not_allowed';
    try {
      assert.equal((await request(path)).data.gatewayAvailable, false);
      assert.equal((await pay('gateway')).status, 503);
      assert.equal(s.db.payments.length + s.calls.length, 0);
    } finally { process.env.STRIPE_TEST_SECRET_KEY = env.STRIPE_TEST_SECRET_KEY; }
  });
});
