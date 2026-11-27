import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { historyIds, swapHistoryFixture } from './helpers/swapHistoryFixture.js';

test('User story 38 my whole-schedule swap request history (isolated read-only mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-swap-history-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });

  function requestFactory(state, { query = '', authenticated = true } = {}) {
    return async () => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/schedules/me/swap-request-history${query}`,
        { headers: { 'Content-Type': 'application/json',
          ...(authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {}) } });
      return { status: response.status, ...await response.json() };
    };
  }

  await t.test('lists my own requests with their group details and statuses', async (t) => {
    const s = swapHistoryFixture(t);
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.equal(r.data.requests.length, 4, 'only my own requests are listed');
    assert.equal(s.listFilter.student, ids.user, 'the query is scoped to the session user');

    const [open, withdrawn, expired, completed] = r.data.requests;
    assert.equal(open.status, 'open'); assert.equal(open.statusLabel, 'Open');
    assert.equal(withdrawn.status, 'withdrawn'); assert.equal(withdrawn.statusLabel, 'Withdrawn');
    assert.equal(expired.status, 'expired'); assert.equal(expired.statusLabel, 'Expired');
    assert.equal(completed.status, 'completed'); assert.equal(completed.statusLabel, 'Completed');

    assert.equal(open.currentGroupNumber, 4);
    assert.deepEqual(open.desiredGroupNumbers, [2, 5]);
    assert.equal(open.submittedAt, '2026-11-10T09:00:00.000Z');
    assert.equal(open.statusChangedAt, null);
    assert.equal(open.term.academicYear, '2026/2027');
    assert.equal(open.term.season, 'winter');

    assert.equal(completed.currentGroupNumber, 7, 'the group at submission is kept');
    assert.deepEqual(completed.desiredGroupNumbers, [3]);
    assert.equal(completed.newGroupNumber, 3, 'a completed request shows the group it moved to');
    assert.equal(completed.statusChangedAt, '2026-05-04T11:00:00.000Z');
    assert.equal(completed.term.academicYear, '2025/2026', 'history spans terms');

    assert.deepEqual(r.data.requests.map((request) => request.id), [
      '800000000000000000000011', '800000000000000000000013',
      '800000000000000000000014', '800000000000000000000012',
    ], 'the newest request comes first');
  });

  await t.test('never exposes the partner or any other student', async (t) => {
    const s = swapHistoryFixture(t);
    const r = await requestFactory(s)();
    const body = JSON.stringify(r.data);
    assert.equal(body.includes('completedWith'), false);
    assert.equal(body.includes('statusChangedBy'), false);
    assert.equal(body.includes(historyIds.otherStudent), false);
    assert.equal(body.includes('64-12345'), false);
    for (const request of r.data.requests) {
      assert.deepEqual(Object.keys(request).sort(), [
        'currentGroupNumber', 'desiredGroupNumbers', 'id', 'newGroupNumber',
        'status', 'statusChangedAt', 'statusLabel', 'submittedAt', 'term',
      ], 'the DTO carries group details and statuses only');
    }
  });

  await t.test('an empty history is a successful empty result', async (t) => {
    const s = swapHistoryFixture(t); s.requests = [];
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.requests, []);
    assert.match(r.data.message, /not submitted any whole-schedule swap requests/);
  });

  await t.test('advising students, staff roles, missing sessions and unknown filters are refused', async (t) => {
    const anonymous = swapHistoryFixture(t);
    assert.equal((await requestFactory(anonymous, { authenticated: false })()).status, 401);
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const staff = swapHistoryFixture(t); staff.actor = { _id: ids.other, role };
      assert.equal((await requestFactory(staff)()).status, 403);
    }
    const advising = swapHistoryFixture(t);
    advising.profile.studentType = 'advising'; advising.profile.advisingReason = 'probation';
    assert.equal((await requestFactory(advising)()).status, 403);
    const withoutProfile = swapHistoryFixture(t); withoutProfile.profile = null;
    assert.equal((await requestFactory(withoutProfile)()).status, 404);
    const filtered = swapHistoryFixture(t);
    assert.equal((await requestFactory(filtered, { query: `?student=${historyIds.otherStudent}` })()).status, 400);
  });

  await t.test('an open request whose term swap deadline passed is shown as Expired', async (t) => {
    const s = swapHistoryFixture(t);
    s.requests.push({ _id: '800000000000000000000016', student: ids.user, term: historyIds.previousTerm, status: 'open',
      currentGroupNumber: 7, desiredGroupNumbers: [2], statusChangedAt: null, createdAt: '2026-05-02T09:00:00.000Z' });
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    const late = r.data.requests.find((request) => request.id === '800000000000000000000016');
    assert.equal(late.status, 'expired');
    assert.equal(late.statusLabel, 'Expired');
    assert.ok(late.statusChangedAt, 'the expiry time is recorded');
    assert.equal(String(s.expiryFilter.student), String(ids.user), 'only my own requests are expired on read');
    const current = r.data.requests.find((request) => request.id === '800000000000000000000011');
    assert.equal(current.status, 'open', 'a request before the deadline stays open');
    const other = s.requests.find((request) => request._id === '800000000000000000000015');
    assert.equal(other.status, 'open', 'another student is never touched');
  });
});
