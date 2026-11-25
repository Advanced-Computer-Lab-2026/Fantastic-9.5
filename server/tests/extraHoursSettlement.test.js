import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { getMySettlementRequests, confirmSettlementChoice } from '../src/services/extraHoursSettlement.service.js';
import { settlementFixture } from './helpers/settlementFixture.js';
import { ids } from './helpers/templateFixture.js';

test('User story 90 extra-hours settlement choice (isolated mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-settlement-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/extra-hours`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });
  const body = (option = 'payNow') => ({ settlementOption: option, expectedVersion: 0 });
  async function request({ method = 'PUT', path = `/${ids.template}/settlement-choice`, input = body(), auth = true } = {}) {
    const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json',
      ...(auth ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(input) }) });
    return { status: response.status, ...await response.json() };
  }
  await t.test('lists only owned approved requests, preserving Awaiting Payment Choice on reads', async (t) => {
    const s = settlementFixture(t); const first = s.requests[0];
    s.requests.push({ ...first, _id: ids.course, decision: null }, { ...first, _id: ids.lecture, decision: 'rejected' });
    const before = structuredClone(s.requests);
    const r = await request({ method: 'GET', path: '/me' });
    assert.equal(r.status, 200); assert.equal(r.data.requests.length, 1);
    const item = r.data.requests[0]; assert.equal(item._id, ids.template); assert.equal(item.choiceStatus, 'Awaiting Payment Choice');
    assert.equal(item.canChoose, true); assert.equal(item.totalAmount, 160000); assert.equal(item.items[0].unitPrice, 80000);
    assert.equal(item.student, undefined); assert.equal(r.data.currency, 'EGP'); assert.equal(r.data.minorUnitFactor, 100);
    assert.deepEqual(r.data.settlementOptions, ['payNow', 'deferred']); assert.deepEqual(s.requests, before); assert.equal(s.updates.length, 0);
    assert.deepEqual(s.reads[0], { student: ids.user, decision: 'approved' });
  });

  await t.test('story 88 returns both approved courses with their saved credit hours and itemized prices', async (t) => {
    const s = settlementFixture(t);
    const [approved] = s.requests;
    approved.items.push({ course: { _id: ids.lecture, code: 'CSEN 601', name: 'Computer Networks' },
      hours: 3, kind: 'repeated', unitPrice: 100000, subtotal: 300000 });
    approved.totalHours = 5;
    approved.totalAmount = 460000;
    const response = await request({ method: 'GET', path: '/me' });
    assert.equal(response.status, 200);
    assert.equal(response.data.requests.length, 1);
    const [view] = response.data.requests;
    assert.deepEqual(view.items, approved.items);
    assert.deepEqual([view.totalHours, view.totalAmount], [5, 460000]);
    assert.deepEqual(view.term, approved.term);
    assert.equal(s.updates.length, 0);
  });
  for (const option of ['payNow', 'deferred']) await t.test(`confirms ${option} once without payment, charge, schedule or activation`, async (t) => {
    const s = settlementFixture(t); const before = structuredClone(s.requests[0]);
    const r = await request({ input: body(option) }); assert.equal(r.status, 200);
    assert.equal(r.data.request.settlementOption, option); assert.equal(r.data.request.version, 1); assert.equal(r.data.request.canChoose, false);
    assert.equal(r.data.request.choiceStatus, option === 'payNow' ? 'Awaiting Payment' : 'Awaiting Installment Confirmation');
    assert.deepEqual(s.requests[0], { ...before, settlementOption: option, __v: 1 });
    assert.deepEqual(s.updates[0].update, { $set: { settlementOption: option }, $inc: { __v: 1 } });
    assert.equal(s.updates[0].filter.student, ids.user); assert.equal(s.updates[0].filter.decision, 'approved');
    assert.equal(s.updates[0].filter.settlementOption, null); assert.equal(s.updates[0].options.runValidators, true);
    assert.equal((await request({ input: body(option) })).status, 409);
    assert.equal((await request({ input: { ...body(option === 'payNow' ? 'deferred' : 'payNow'), expectedVersion: 1 } })).status, 409);
    const loaded = await request({ method: 'GET', path: '/me' }); assert.equal(loaded.data.requests[0].settlementOption, option);
  });
  await t.test('competing choices have one winner, including choices from separate tabs', async (t) => {
    const s = settlementFixture(t);
    const results = await Promise.all([request({ input: body('payNow') }), request({ input: body('deferred') })]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]); assert.equal(s.requests[0].__v, 1);
  });
  await t.test('missing and foreign IDs give the same 404 and preserve both owners', async (t) => {
    const s = settlementFixture(t); const before = structuredClone(s.requests);
    for (const id of [ids.offering, ids.lecture]) assert.equal((await request({ path: `/${id}/settlement-choice` })).status, 404);
    assert.deepEqual(s.requests, before);
  });
  for (const [name, changes] of [
    ['pending', { decision: null }], ['rejected', { decision: 'rejected' }], ['withdrawn', { withdrawnAt: new Date() }],
    ['cancelled', { cancelledAt: new Date() }], ['revoked', { revokedAt: new Date() }], ['active', { activatedAt: new Date() }],
    ['stale', { __v: 1 }], ['already chosen', { settlementOption: 'deferred' }],
  ]) await t.test(`rejects ${name} requests without changing them`, async (t) => {
    const s = settlementFixture(t); Object.assign(s.requests[0], changes); const before = structuredClone(s.requests);
    assert.equal((await request()).status, 409); assert.deepEqual(s.requests, before);
  });
  await t.test('cancellation or approval changes while confirming are checked at the write', async (t) => {
    const s = settlementFixture(t); s.race = (item) => { item.cancelledAt = new Date(); };
    assert.equal((await request()).status, 409); assert.equal(s.requests[0].settlementOption, null);
    s.requests[0].cancelledAt = null; s.race = (item) => { item.decision = 'rejected'; };
    assert.equal((await request()).status, 409); assert.equal(s.requests[0].settlementOption, null);
  });
  await t.test('legacy request with no version can confirm its first choice', async (t) => {
    const s = settlementFixture(t); delete s.requests[0].__v;
    assert.equal((await request()).status, 200); assert.equal(s.requests[0].__v, 1);
    assert.deepEqual(s.updates[0].filter.$or, [{ __v: 0 }, { __v: { $exists: false } }]);
  });
  for (const role of ['admin', 'advisor', 'coordinator', 'normal']) await t.test(`rejects ${role} for reads and choices`, async (t) => {
    const s = settlementFixture(t); if (role === 'normal') s.profile.studentType = 'normal'; else s.role = role;
    assert.equal((await request()).status, 403); assert.equal((await request({ method: 'GET', path: '/me' })).status, 403);
    assert.equal(s.updates.length, 0);
  });
  await t.test('unauthenticated, deactivated and missing-profile sessions are rejected', async (t) => {
    const s = settlementFixture(t);
    for (const opts of [{}, { method: 'GET', path: '/me' }]) {
      assert.equal((await request({ ...opts, auth: false })).status, 401);
      s.active = false; assert.equal((await request(opts)).status, 401); s.active = true;
      s.profile = null; assert.equal((await request(opts)).status, 404); s.profile = { studentType: 'advising' };
    }
    assert.equal(s.updates.length, 0);
  });
  const invalid = [null, [], {}, { ...body(), settlementOption: 'wallet' }, { ...body(), settlementOption: { $ne: null } },
    { settlementOption: 'payNow' }, { ...body(), expectedVersion: -1 }, { ...body(), expectedVersion: 0.5 },
    { ...body(), expectedVersion: '0' }, { ...body(), student: ids.other }, { ...body(), totalAmount: 1 },
    { ...body(), activatedAt: new Date().toISOString() }];
  for (const [index, input] of invalid.entries()) await t.test(`rejects malformed or injected choice ${index + 1}`, async (t) => {
    const s = settlementFixture(t); assert.equal((await request({ input })).status, 400); assert.equal(s.updates.length, 0);
  });
  await t.test('invalid IDs and unexpected queries are rejected before request access', async (t) => {
    const s = settlementFixture(t);
    for (const path of ['/bad-id/settlement-choice', '/me?student=someone', `/${ids.template}/settlement-choice?amount=1`]) {
      assert.equal((await request({ path, ...(path.startsWith('/me') ? { method: 'GET' } : {}) })).status, 400);
    }
    assert.equal(s.reads.length, 0); assert.equal(s.updates.length, 0);
  });
  await t.test('empty approved list is valid, and direct service callers retain role guards', async (t) => {
    const s = settlementFixture(t); s.requests = [];
    assert.deepEqual((await request({ method: 'GET', path: '/me' })).data.requests, []);
    await assert.rejects(() => getMySettlementRequests({ id: ids.user, role: 'admin' }), { statusCode: 403 });
    await assert.rejects(() => confirmSettlementChoice(ids.template, body(), { id: ids.user, role: 'advisor' }), { statusCode: 403 });
  });
});
