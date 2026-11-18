import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { DeferredCharge } from '../src/models/DeferredCharge.js';
import { ExtraHoursPayment } from '../src/models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursReversal } from '../src/models/ExtraHoursReversal.js';
import { Notification } from '../src/models/Notification.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';

const id = '100000000000000000000001';
const student = '100000000000000000000002';
const advisor = '100000000000000000000003';
const otherAdvisor = '100000000000000000000004';
const coordinator = '100000000000000000000005';
const admin = '100000000000000000000006';
const roles = { [student]: 'student', [advisor]: 'advisor', [otherAdvisor]: 'advisor', [coordinator]: 'coordinator', [admin]: 'admin' };

function query(read) {
  const chain = {
    select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => structuredClone(await read()),
  };
  return chain;
}

test('Story 96 withdrawal is limited to the original Advisor and pending requests', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-withdrawal-test';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const base = `http://127.0.0.1:${server.address().port}/api/extra-hours`;
  const withdraw = `/${id}/withdraw`;
  async function request(path, { method = 'POST', user = advisor, body } = {}) {
    const response = await fetch(base + path, {
      method, headers: {
        ...(user && { Cookie: `session=${signSessionToken(user)}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  }

  function fixture(t, fields = {}) {
    const row = { _id: id, student, requestedBy: advisor, items: [], totalHours: 2, __v: 0, ...fields };
    let approvalsCanWrite = () => {};
    const matches = (filter) => Object.entries(filter).every(([key, value]) => value === null ? row[key] == null : row[key] === value);
    t.mock.method(User, 'findById', (id) => ({ select: async () => ({ _id: id, role: roles[id], isActive: true }) }));
    t.mock.method(StudentProfile, 'findOne', () => query(() => ({ studentType: 'advising' })));
    t.mock.method(ExtraHoursRequest, 'exists', async (filter) => matches(filter) ? { _id: id } : null);
    t.mock.method(ExtraHoursRequest, 'findById', () => query(() => row));
    t.mock.method(ExtraHoursRequest, 'find', (filter) => query(() => matches(filter)
      ? [{ ...row, requestedBy: { _id: row.requestedBy } }] : []));
    t.mock.method(ExtraHoursRequest, 'findOneAndUpdate', (filter, changes) => {
      const write = () => {
        if (!matches(filter)) return null;
        Object.assign(row, changes.$set);
        row.__v += changes.$inc?.__v ?? 0;
        return row;
      };
      if (changes.$set.withdrawnAt) return query(write);
      return (async () => { await approvalsCanWrite(); return write(); })();
    });
    for (const model of [ExtraHoursPayment, DeferredCharge, ExtraHoursReversal]) t.mock.method(model, 'find', () => query(() => []));
    const notice = t.mock.method(Notification, 'create', async () => ({}));
    return { row, notice, pauseDecision: (wait) => { approvalsCanWrite = wait; } };
  }

  const history = (user) => request(`/students/${student}`, { method: 'GET', user });
  const reject = () => request(`/${id}/decision`, {
    user: coordinator, method: 'PATCH', body: { decision: 'rejected', decisionNote: 'Reviewed.' },
  });

  await t.test('hides the action from other roles and preserves the original request in history', async (t) => {
    const { row, notice } = fixture(t);
    assert.equal((await history(advisor)).data[0].canWithdraw, true);
    assert.equal((await history(otherAdvisor)).data[0].canWithdraw, false);
    assert.equal((await history(coordinator)).data[0].canWithdraw, false);
    assert.equal((await request(withdraw, { user: null })).status, 401);
    for (const user of [admin, coordinator, student]) assert.equal((await request(withdraw, { user })).status, 403);
    assert.equal((await request(withdraw, { user: otherAdvisor })).status, 404);
    assert.equal((await request('/bad-id/withdraw')).status, 400);
    assert.equal((await request(withdraw, { body: { requestedBy: otherAdvisor } })).status, 400);
    assert.equal((await request(withdraw + '?decision=approved')).status, 400);
    assert.equal(row.withdrawnAt, undefined);

    const result = await request(withdraw);
    assert.equal(result.status, 200);
    assert.equal(result.data.withdrawnAt, row.withdrawnAt.toISOString());
    assert.equal(row.__v, 1);
    const [retained] = (await history(advisor)).data;
    assert.equal(retained.id, id);
    assert.equal(retained.derivedStatus, 'Withdrawn');
    assert.equal(retained.canWithdraw, false);
    assert.equal((await request(withdraw)).status, 409);
    assert.equal((await reject()).status, 409);
    assert.equal(notice.mock.callCount(), 0);
  });

  await t.test('blocks decided, paid, deferred, and previously withdrawn requests', async (t) => {
    const { row } = fixture(t);
    for (const fields of [
      { decision: 'approved' }, { decision: 'rejected' },
      { decision: 'approved', settlementOption: 'payNow', activatedAt: new Date() },
      { decision: 'approved', settlementOption: 'deferred', activatedAt: new Date() },
      { withdrawnAt: new Date() },
    ]) {
      Object.assign(row, { decision: null, settlementOption: null, activatedAt: null, withdrawnAt: null }, fields);
      const before = structuredClone(row);
      assert.equal((await request(withdraw)).status, 409);
      assert.deepEqual(row, before);
    }
  });

  await t.test('a Coordinator decision using a stale read loses after withdrawal', async (t) => {
    const { row, pauseDecision, notice } = fixture(t);
    const entered = Promise.withResolvers();
    const release = Promise.withResolvers();
    pauseDecision(() => { entered.resolve(); return release.promise; });
    const deciding = reject();
    try {
      await entered.promise;
      assert.equal((await request(withdraw)).status, 200);
    } finally {
      release.resolve();
    }
    assert.equal((await deciding).status, 409);
    assert.ok(row.withdrawnAt);
    assert.equal(row.decision, undefined);
    assert.equal(notice.mock.callCount(), 0);
  });

  await t.test('a Coordinator decision that commits first prevents withdrawal', async (t) => {
    const { row } = fixture(t);
    assert.equal((await reject()).status, 200);
    assert.equal((await request(withdraw)).status, 409);
    assert.equal(row.decision, 'rejected');
    assert.equal(row.withdrawnAt, undefined);
  });
});
