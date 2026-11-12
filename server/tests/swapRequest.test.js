import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { templateIds } from './helpers/scheduleViewFixture.js';
import { swapRequestFixture } from './helpers/swapRequestFixture.js';

test('User story 35 whole-schedule swap requests (isolated transactional database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-swap-request-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });

  function requestFactory(state, { method = 'GET', query = '', authenticated = true } = {}) {
    return async (input) => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/schedules/me/swap-request${query}`,
        { method, headers: { 'Content-Type': 'application/json',
          ...(authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {}) },
        ...(method === 'POST' ? { body: JSON.stringify(input) } : {}) });
      return { status: response.status, ...await response.json() };
    };
  }

  await t.test('lists the read-only current group, complete schedule and eligible groups', async (t) => {
    const s = swapRequestFixture(t); const get = requestFactory(s);
    const r = await get();
    assert.equal(r.status, 200);
    assert.equal(r.data.currentGroup, 3);
    assert.deepEqual(r.data.courseCodes, ['CSEN 102']);
    assert.equal(r.data.currentSchedule.totalCreditHours, 4);
    assert.deepEqual(r.data.currentSchedule.courses[0].code, 'CSEN 102');
    assert.equal(r.data.currentSchedule.courses[0].groups.length, 2, 'lecture and tutorial details come from the server');
    assert.deepEqual(r.data.groups.map((group) => group.templateId), [templateIds.different, templateIds.exact]);
    assert.equal(r.data.term.id, ids.term); assert.equal(r.data.term.swapDeadline, s.term.swapDeadline);
    assert.equal(r.data.request, null); assert.equal(r.data.canSubmit, true); assert.equal(r.data.message, '');
  });

  await t.test('creates one open request from a single desired group inside a transaction', async (t) => {
    const s = swapRequestFixture(t); const post = requestFactory(s, { method: 'POST' });
    const r = await post({ groupNumbers: [1] });
    assert.equal(r.status, 201); assert.equal(s.transactions, 1);
    assert.equal(r.data.request.status, 'open');
    assert.deepEqual(r.data.request.desiredGroupNumbers, [1]);
    assert.deepEqual(s.requests[0].desiredGroupNumbers, [1]);
    assert.equal(s.requests[0].currentGroupNumber, 3);
    assert.equal(s.requests[0].student, ids.user);
    assert.equal(String(s.requests[0].term), ids.term);
  });

  await t.test('accepts multiple desired groups and stores them ordered', async (t) => {
    const s = swapRequestFixture(t); const post = requestFactory(s, { method: 'POST' });
    const r = await post({ groupNumbers: [8, 1] });
    assert.equal(r.status, 201);
    assert.deepEqual(r.data.request.desiredGroupNumbers, [1, 8]);
    assert.deepEqual(s.requests[0].desiredGroupNumbers, [1, 8]);
  });

  await t.test('the view shows the active request and disables submitting again', async (t) => {
    const s = swapRequestFixture(t);
    s.request = { _id: ids.offering, student: ids.user, term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3, createdAt: '2026-11-01T09:00:00.000Z' };
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.request.desiredGroupNumbers, [1]); assert.equal(r.data.request.status, 'open');
    assert.equal(r.data.request.submittedAt, '2026-11-01T09:00:00.000Z');
    assert.equal(r.data.canSubmit, false);
  });

  await t.test('rejects empty, non-integer, duplicate and ineligible selections', async (t) => {
    const s = swapRequestFixture(t); const post = requestFactory(s, { method: 'POST' });
    const empty = await post({ groupNumbers: [] });
    assert.equal(empty.status, 400); assert.match(empty.error.message, /at least one eligible group/);
    const typed = await post({ groupNumbers: [0] });
    assert.equal(typed.status, 400); assert.match(typed.error.message, /group number/);
    const duplicates = await post({ groupNumbers: [1, 1] });
    assert.equal(duplicates.status, 400); assert.match(duplicates.error.message, /only once/);
    const ineligible = await post({ groupNumbers: [9] });
    assert.equal(ineligible.status, 400); assert.match(ineligible.error.message, /not an eligible/);
    assert.equal(s.requests.length, 0);
  });

  await t.test('rejects a second request while one is still active', async (t) => {
    const s = swapRequestFixture(t);
    s.request = { _id: ids.offering, student: ids.user, term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3, createdAt: '2026-11-01T09:00:00.000Z' };
    const r = await requestFactory(s, { method: 'POST' })({ groupNumbers: [8] });
    assert.equal(r.status, 409); assert.match(r.error.message, /active whole-schedule swap request/);
    assert.equal(s.requests.length, 0); assert.equal(s.transactions, 1, 'the conflict is detected inside the transaction');
  });

  await t.test('rejects submissions after the swap deadline on the server', async (t) => {
    const s = swapRequestFixture(t);
    s.term.swapDeadline = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const get = requestFactory(s)();
    const r = await requestFactory(s, { method: 'POST' })({ groupNumbers: [1] });
    assert.equal(r.status, 409); assert.match(r.error.message, /deadline for this term has passed/);
    const view = await get;
    assert.equal(view.status, 200); assert.equal(view.data.canSubmit, false);
    assert.match(view.data.message, /deadline for this term has passed/);
    assert.equal(s.requests.length, 0);
  });

  await t.test('requires a processed schedule before viewing or submitting a request', async (t) => {
    const s = swapRequestFixture(t); s.schedule.processedAt = null;
    const view = await requestFactory(s)();
    assert.equal(view.status, 200); assert.equal(view.data.currentSchedule, null);
    assert.match(view.data.message, /assigned schedule/);
    const r = await requestFactory(s, { method: 'POST' })({ groupNumbers: [1] });
    assert.equal(r.status, 400); assert.match(r.error.message, /assigned schedule/);
  });

  await t.test('without a configured term the view explains it and submissions are impossible', async (t) => {
    const s = swapRequestFixture(t); s.term = null;
    const view = await requestFactory(s)();
    assert.equal(view.status, 200); assert.equal(view.data.term, null); assert.match(view.data.message, /No academic term/);
    const r = await requestFactory(s, { method: 'POST' })({ groupNumbers: [1] });
    assert.equal(r.status, 404); assert.match(r.error.message, /No academic term/);
  });

  await t.test('a duplicate race on the open-request index is a conflict, not a crash', async (t) => {
    const s = swapRequestFixture(t);
    s.createFailure = Object.assign(new Error('duplicate'), { code: 11000 });
    const r = await requestFactory(s, { method: 'POST' })({ groupNumbers: [1] });
    assert.equal(r.status, 409); assert.match(r.error.message, /active whole-schedule swap request/);
  });

  await t.test('advising students, staff roles, missing sessions and unknown filters are refused', async (t) => {
    const s = swapRequestFixture(t);
    s.profile.studentType = 'advising'; s.profile.advisingReason = 'probation'; delete s.profile.studyGroup;
    assert.equal((await requestFactory(s)()).status, 403);
    assert.equal((await requestFactory(s, { method: 'POST' })({ groupNumbers: [1] })).status, 403);
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const staff = swapRequestFixture(t); staff.actor = { _id: ids.other, role };
      assert.equal((await requestFactory(staff)()).status, 403);
    }
    const anonymous = swapRequestFixture(t);
    assert.equal((await requestFactory(anonymous, { authenticated: false })()).status, 401);
    assert.equal((await requestFactory(anonymous, { method: 'POST', authenticated: false })({ groupNumbers: [1] })).status, 401);
    const filtered = swapRequestFixture(t);
    assert.equal((await requestFactory(filtered, { query: `?student=${ids.other}` })()).status, 400);
  });

  await t.test('withdraws the student’s own open request without touching groups or schedules', async (t) => {
    const s = swapRequestFixture(t); const remove = requestFactory(s, { method: 'DELETE' });
    s.request = { _id: ids.other, student: ids.user, term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3, __v: 0 };
    const entriesBefore = structuredClone(s.schedule.entries);
    const r = await remove();
    assert.equal(r.status, 200);
    assert.equal(r.data.request.status, 'withdrawn');
    assert.equal(s.request.status, 'withdrawn');
    assert.equal(s.request.statusChangedBy, ids.user);
    assert.ok(s.request.statusChangedAt);
    assert.equal(s.transactions, 1);
    assert.deepEqual(s.schedule.entries, entriesBefore, 'schedules stay untouched');
    assert.equal(s.profile.studyGroup, 3, 'groups stay untouched');
    assert.equal(s.requests.length, 0, 'no new rows are created');
  });

  await t.test('withdrawal is refused without an owned open request', async (t) => {
    const s = swapRequestFixture(t); const remove = requestFactory(s, { method: 'DELETE' });
    assert.match((await remove()).error.message, /do not have an open/);
    assert.equal((await remove()).status, 404);

    const someone = swapRequestFixture(t); const theirRemove = requestFactory(someone, { method: 'DELETE' });
    someone.request = { _id: ids.other, student: '600000000000000000000031', term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3 };
    assert.equal((await theirRemove()).status, 404, 'another student’s request is invisible');
    assert.equal(someone.request.status, 'open');

    for (const status of ['completed', 'withdrawn', 'expired']) {
      const closed = swapRequestFixture(t); const closedRemove = requestFactory(closed, { method: 'DELETE' });
      closed.request = { _id: ids.other, student: ids.user, term: ids.term, status,
        desiredGroupNumbers: [1], currentGroupNumber: 3 };
      const r = await closedRemove();
      assert.equal(r.status, 409); assert.match(r.error.message, new RegExp(`already ${status}`));
      assert.equal(closed.request.status, status, 'a closed request never flips');
    }
  });

  await t.test('withdrawal after the deadline is refused and repeated or lost races stay safe', async (t) => {
    const s = swapRequestFixture(t); const remove = requestFactory(s, { method: 'DELETE' });
    s.request = { _id: ids.other, student: ids.user, term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3, __v: 0 };
    s.term.swapDeadline = new Date(Date.now() - 60_000).toISOString();
    const r = await remove();
    assert.equal(r.status, 409); assert.match(r.error.message, /deadline for this term has passed/);
    assert.equal(s.request.status, 'open'); assert.equal(s.transactions, 0);

    s.term.swapDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    assert.equal((await remove()).status, 200);
    const again = await remove();
    assert.equal(again.status, 409); assert.match(again.error.message, /already withdrawn/);
    assert.equal(s.request.status, 'withdrawn', 'the second attempt changes nothing');

    const race = swapRequestFixture(t); const raceRemove = requestFactory(race, { method: 'DELETE' });
    race.request = { _id: ids.other, student: ids.user, term: ids.term, status: 'open',
      desiredGroupNumbers: [1], currentGroupNumber: 3, __v: 0 };
    race.withdrawSomeoneElseFirst = true; // a concurrent transition wins the conditional update
    const loser = await raceRemove();
    assert.equal(loser.status, 409); assert.match(loser.error.message, /changed while it was being withdrawn/);
    assert.equal(race.request.status, 'open', 'the lost race rolls back to fully open');
    assert.equal(race.transactions, 1);
  });

  await t.test('withdraw endpoint follows the existing auth rules', async (t) => {
    const anonymous = swapRequestFixture(t);
    assert.equal((await requestFactory(anonymous, { method: 'DELETE', authenticated: false })()).status, 401);
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const staff = swapRequestFixture(t); staff.actor = { _id: ids.other, role };
      assert.equal((await requestFactory(staff, { method: 'DELETE' })()).status, 403);
    }
    const advising = swapRequestFixture(t);
    advising.profile.studentType = 'advising'; advising.profile.advisingReason = 'probation';
    assert.equal((await requestFactory(advising, { method: 'DELETE' })()).status, 403);
    const filtered = swapRequestFixture(t);
    assert.equal((await requestFactory(filtered, { method: 'DELETE', query: '?id=1' })()).status, 400);
  });
});
