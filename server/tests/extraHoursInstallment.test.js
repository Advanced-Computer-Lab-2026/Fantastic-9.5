import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { extraHoursPaymentFixture } from './helpers/extraHoursPaymentFixture.js';
import { ids } from './helpers/templateFixture.js';

test('Story 92 next-installment confirmation (isolated database)', async (t) => {
  const key = 'UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE';
  const dueDate = '2099-06-15';
  const previousDate = process.env[key];
  const previousSecret = process.env.JWT_SECRET;
  process.env[key] = dueDate;
  process.env.JWT_SECRET = 'isolated-installment-fixture';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (previousDate === undefined) delete process.env[key]; else process.env[key] = previousDate;
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  const base = `http://127.0.0.1:${server.address().port}/api/extra-hours`;
  const path = `/${ids.template}/installment`;
  const installment = { label: 'Next university installment', dueDate };
  const body = { expectedVersion: 1, expectedDueDate: dueDate };

  function fixture(t) {
    const s = extraHoursPaymentFixture(t);
    s.db.requests[0].settlementOption = 'deferred';
    return s;
  }
  async function request(url = path, { method = 'GET', data, auth = true } = {}) {
    const response = await fetch(base + url, { method, headers: {
      ...(auth ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
    }, body: data === undefined ? undefined : JSON.stringify(data) });
    return { status: response.status, ...await response.json() };
  }
  const confirm = (data = body) => request(path, { method: 'POST', data });

  await t.test('review does not create a charge, activate hours, or change wallet and draft', async (t) => {
    const s = fixture(t);
    const before = structuredClone(s.db);
    const review = await request();
    assert.equal(review.status, 200);
    assert.deepEqual(review.data, { amount: 160000, version: 1, activated: false, canReview: true, installment, charge: null });
    assert.deepEqual(s.db, before);
    assert.equal(s.calls.length, 0);
  });

  await t.test('confirmation creates one outstanding charge and activates the same request and draft once', async (t) => {
    const s = fixture(t);
    const before = structuredClone(s.db);
    const results = await Promise.all([confirm(), confirm()]);
    const result = { amount: 160000, version: 2, activated: true, canReview: false, installment: null,
      charge: { id: String(s.db.charges[0]._id), amount: 160000, status: 'outstanding', installment } };
    for (const response of results) {
      assert.equal(response.status, 200, JSON.stringify(response));
      assert.deepEqual(response.data, result);
    }
    assert.equal(s.db.charges.length, 1);
    const [charge] = s.db.charges;
    assert.equal(charge.request, ids.template);
    assert.equal(charge.student, ids.user);
    assert.equal(charge.reference, `installment-${ids.template}`);
    assert.equal(charge.installment.dueDate, `${dueDate}T00:00:00.000Z`);
    assert.ok(charge.confirmedAt);
    assert.ok(s.db.requests[0].activatedAt);
    assert.equal(s.db.requests[0].__v, 2);
    assert.equal(s.db.schedules[0].__v, 5);
    assert.deepEqual(s.db.schedules[0].entries, [
      ...before.schedules[0].entries, { offering: ids.offering, extraHoursRequest: ids.template },
    ]);
    assert.deepEqual(s.db.wallets, before.wallets);
    assert.deepEqual(s.db.ledger, before.ledger);
    assert.deepEqual(s.db.payments, before.payments);
    assert.equal(s.calls.length, 0);
    process.env[key] = '2099-09-01';
    try { assert.deepEqual((await request()).data, result); }
    finally { process.env[key] = dueDate; }
  });

  await t.test('charge insert and schedule-write failures both roll back', async (t) => {
    const s = fixture(t);
    const before = structuredClone(s.db);
    s.failDeferredChargeWrite = true;
    assert.equal((await confirm()).status, 409);
    assert.deepEqual(s.db, before);
    s.failDeferredChargeWrite = false;
    s.failScheduleWrite = true;
    assert.match((await confirm()).error.message, /schedule changed/);
    assert.deepEqual(s.db, before);
    s.failScheduleWrite = false;
    assert.equal((await confirm()).data.activated, true);
    assert.equal(s.db.charges.length, 1);
  });

  await t.test('blocks unauthorized or unavailable requests and does not accept injected financial details', async (t) => {
    const s = fixture(t);
    assert.equal((await request(path, { method: 'POST', data: body, auth: false })).status, 401);
    s.role = 'advisor'; assert.equal((await confirm()).status, 403);
    s.role = 'student'; s.db.profiles[0].studentType = 'normal';
    assert.equal((await request()).status, 403);
    s.db.profiles[0].studentType = 'advising';
    const own = s.db.requests[0];
    own.student = ids.other;
    assert.equal((await confirm()).status, 404);
    own.student = ids.user;
    for (const change of [
      { decision: 'rejected' }, { withdrawnAt: new Date() }, { revokedAt: new Date() }, { cancelledAt: new Date() },
      { settlementOption: 'payNow' }, { settlementOption: null },
    ]) {
      s.db.requests[0] = { ...own, ...change };
      assert.equal((await confirm()).status, 409);
    }
    s.db.requests[0] = own;
    for (const extra of [{ amount: 1 }, { student: ids.other }, { status: 'outstanding' }, { expectedDueDate: {} }]) {
      assert.equal((await confirm({ ...body, ...extra })).status, 400);
    }
    assert.equal(s.db.charges.length + s.db.ledger.length + s.db.payments.length + s.calls.length, 0);
    assert.equal(own.activatedAt, null);
  });

  await t.test('requires a current installment date and the exact reviewed version and date', async (t) => {
    const s = fixture(t);
    const before = structuredClone(s.db);
    assert.equal((await confirm({ ...body, expectedVersion: 0 })).status, 409);
    assert.match((await confirm({ ...body, expectedDueDate: '2099-08-01' })).error.message, /date changed/);
    try {
      for (const invalid of ['', '2099-02-30', '2000-01-01']) {
        process.env[key] = invalid;
        assert.equal((await request()).data.installment, null);
        assert.match((await confirm()).error.message, /date is unavailable/);
      }
    } finally { process.env[key] = dueDate; }
    assert.deepEqual(s.db, before);
  });

  await t.test('does not create an installment charge alongside a pending or completed payment', async (t) => {
    const s = fixture(t);
    for (const status of ['pending', 'succeeded']) {
      s.db.payments = [{ _id: ids.tutorial, request: ids.template, student: ids.user, method: 'gateway', status }];
      assert.match((await confirm()).error.message, /payment already exists/);
    }
    s.db.payments = [];
    const pay = (method) => request(`/${ids.template}/payment`, { method: 'POST', data: { method, expectedVersion: 1 } });
    assert.equal((await pay('wallet')).status, 409);
    assert.equal(s.db.charges.length + s.db.ledger.length + s.db.payments.length + s.calls.length, 0);
    assert.equal(s.db.requests[0].activatedAt, null);
  });
});
