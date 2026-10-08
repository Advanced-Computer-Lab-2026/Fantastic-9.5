import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { assignAdvisor } from '../src/services/student.service.js';
import { assignmentFixture, ids } from './helpers/advisorAssignmentFixture.js';

test('Requirements 14 and 15 advisor assignments (isolated transactional mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'assignment-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  const input = () => ({ advisorId: ids.nextAdvisor, expectedAdvisorId: ids.advisor });
  async function request({ method = 'PATCH', path = `/api/students/${ids.student}/advisor`, body = input(),
    actor = ids.coordinator, authenticated = true } = {}) {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
      ...(authenticated ? { Cookie: `session=${signSessionToken(actor)}` } : {}) },
      ...(method !== 'GET' && body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  }
  const options = { method: 'GET', path: '/api/advisors' };

  await t.test('lists only active advisors with current membership and safe fields', async (t) => {
    const state = assignmentFixture(t);
    state.users.push({ _id: '200000000000000000000003', fullName: 'Inactive', email: 'inactive@guc.edu.eg', role: 'advisor', isActive: false });
    state.memberships.push({ user: '200000000000000000000003', removedAt: null },
      { user: ids.coordinator, removedAt: null }, { user: '200000000000000000000099', removedAt: null });
    state.memberships[0].removedAt = new Date();
    const result = await request(options);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data, { advisors: [{ userId: ids.nextAdvisor, fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg' }] });
    state.memberships = [];
    assert.deepEqual((await request(options)).body.data.advisors, []);
    assert.equal(state.transactions, 0);
  });
  for (const operation of [{}, options]) {
    await t.test(`${operation.method ?? 'PATCH'} rejects unauthenticated and deactivated sessions`, async (t) => {
      const state = assignmentFixture(t);
      assert.equal((await request({ ...operation, authenticated: false })).status, 401);
      state.actorActive = false;
      assert.equal((await request(operation)).status, 401);
      assert.equal(state.transactions, 0);
    });
    for (const role of ['admin', 'advisor', 'student']) await t.test(`${operation.method ?? 'PATCH'} rejects ${role}`, async (t) => {
      const state = assignmentFixture(t); state.actorRole = role;
      assert.equal((await request(operation)).status, 403); assert.equal(state.transactions, 0);
    });
  }
  await t.test('first assignment creates one open history record and preserves unrelated data', async (t) => {
    const state = assignmentFixture(t); state.profile.currentAdvisor = null; state.assignments = [];
    const preserved = structuredClone(state.preserved);
    const result = await request({ body: { advisorId: ids.advisor, expectedAdvisorId: null } });
    assert.equal(result.status, 200);
    assert.equal(state.profile.currentAdvisor, ids.advisor);
    assert.equal(state.assignments.length, 1);
    assert.equal(state.assignments[0].endedAt, null);
    assert.equal(state.assignments[0].assignedBy, ids.coordinator);
    assert.deepEqual(state.preserved, preserved);
    assert.deepEqual(result.body.data.assignedAdvisor, { id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' });
  });
  await t.test('reassignment ends the previous record and retains older history, schedule, requests and plans', async (t) => {
    const state = assignmentFixture(t); const preserved = structuredClone(state.preserved);
    const previous = structuredClone(state.assignments[1]);
    const result = await request();
    assert.equal(result.status, 200); assert.equal(state.transactions, 1);
    assert.equal(state.profile.currentAdvisor, ids.nextAdvisor);
    assert.equal(state.assignments.length, 3);
    assert.deepEqual(state.assignments[1], previous);
    assert.ok(state.assignments[0].endedAt instanceof Date);
    assert.deepEqual(state.assignments[0].endedAt, state.assignments[2].assignedAt);
    assert.equal(state.assignments.filter((item) => item.endedAt == null).length, 1);
    assert.deepEqual(state.preserved, preserved);
  });
  await t.test('repeated and stale assignments do not create history or overwrite a newer advisor', async (t) => {
    const state = assignmentFixture(t);
    const before = structuredClone(state.assignments);
    assert.equal((await request({ body: { advisorId: ids.advisor, expectedAdvisorId: ids.advisor } })).status, 409);
    assert.equal((await request({ body: { advisorId: ids.nextAdvisor, expectedAdvisorId: null } })).status, 409);
    assert.deepEqual(state.assignments, before); assert.equal(state.writes.length, 0);
  });
  for (const first of [true, false]) await t.test(`concurrent ${first ? 'first assignment' : 'reassignment'} has one winner`, async (t) => {
    const state = assignmentFixture(t);
    if (first) { state.profile.currentAdvisor = null; state.assignments = []; }
    const body = { advisorId: ids.nextAdvisor, expectedAdvisorId: first ? null : ids.advisor };
    const results = await Promise.all([request({ body }), request({ body })]);
    assert.deepEqual(results.map((item) => item.status).sort(), [200, 409]);
    assert.equal(state.profile.currentAdvisor, ids.nextAdvisor);
    assert.equal(state.assignments.filter((item) => item.endedAt == null).length, 1);
    assert.equal(state.writes.filter((item) => item === 'new history').length, 1);
  });
  for (const failure of ['historyFailure', 'profileFailure', 'profileRace', 'membershipRace']) {
    await t.test(`${failure} rolls back the advisor pointer and complete history`, async (t) => {
      const state = assignmentFixture(t); state[failure] = true;
      const before = structuredClone({ profile: state.profile, memberships: state.memberships, assignments: state.assignments });
      const result = await request();
      assert.equal(result.status, failure.endsWith('Race') ? 409 : 500);
      assert.deepEqual({ profile: state.profile, memberships: state.memberships, assignments: state.assignments }, before);
      assert.equal(state.writes.length, 0);
    });
  }
  for (const scenario of ['missing student', 'normal student', 'missing profile', 'missing advisor', 'wrong advisor role', 'inactive advisor', 'removed advisor', 'missing membership']) {
    await t.test(`rejects ${scenario} without changing assignments`, async (t) => {
      const state = assignmentFixture(t);
      let expected = 409;
      if (scenario === 'missing student') { state.users = state.users.filter((item) => item._id !== ids.student); expected = 404; }
      if (scenario === 'normal student') { state.profile.studentType = 'normal'; expected = 400; }
      if (scenario === 'missing profile') { state.profile = null; expected = 404; }
      if (scenario === 'missing advisor') { state.users = state.users.filter((item) => item._id !== ids.nextAdvisor); expected = 404; }
      if (scenario === 'wrong advisor role') { state.users[3].role = 'coordinator'; expected = 404; }
      if (scenario === 'inactive advisor') state.users[3].isActive = false;
      if (scenario === 'removed advisor') state.memberships[1].removedAt = new Date();
      if (scenario === 'missing membership') state.memberships.pop();
      const before = structuredClone(state.assignments);
      assert.equal((await request()).status, expected);
      assert.deepEqual(state.assignments, before); assert.equal(state.writes.length, 0);
    });
  }
  await t.test('validates IDs, preconditions and unexpected fields before database writes', async (t) => {
    const state = assignmentFixture(t);
    for (const body of [{}, null, [], { ...input(), advisorId: {} }, { ...input(), advisorId: null },
      { ...input(), advisorId: 'not-an-id' }, { advisorId: ids.nextAdvisor }, { ...input(), expectedAdvisorId: [] },
      { ...input(), expectedAdvisorId: 'bad' }, { ...input(), studentId: ids.student }, { ...input(), assignedBy: ids.advisor }]) {
      assert.equal((await request({ body })).status, 400);
    }
    assert.equal((await request({ path: '/api/students/not-an-id/advisor' })).status, 400);
    assert.equal((await request({ ...options, path: '/api/advisors?role=admin' })).status, 400);
    assert.equal(state.transactions, 0);
    await assert.rejects(() => assignAdvisor(ids.student, input(), { id: ids.student, role: 'student' }), { statusCode: 403 });
  });
  await t.test('#15 shows the student’s latest advisor through the own-profile endpoint', async (t) => {
    const state = assignmentFixture(t);
    const own = { method: 'GET', path: `/api/users/me?userId=${ids.coordinator}`, actor: ids.student };
    assert.deepEqual((await request(own)).body.data.student.assignedAdvisor, { fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' });
    assert.equal((await request()).status, 200);
    const result = await request(own);
    assert.deepEqual(result.body.data.student.assignedAdvisor, { fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg' });
    assert.ok(!JSON.stringify(result.body).includes('private'));
    // Removing membership keeps the selected student assignment and the own-profile view.
    state.memberships[1].removedAt = new Date(); state.users[3].isActive = false;
    assert.deepEqual((await request(own)).body.data.student.assignedAdvisor, result.body.data.student.assignedAdvisor);
    assert.equal((await request({ ...own, path: `/api/students/${ids.student}` })).status, 403);
  });
  await t.test('#15 returns an explicit empty assignment and hides advisor fields for normal students', async (t) => {
    const state = assignmentFixture(t); const own = { method: 'GET', path: '/api/users/me', actor: ids.student };
    state.profile.currentAdvisor = null;
    assert.equal((await request(own)).body.data.student.assignedAdvisor, null);
    state.profile.currentAdvisor = ids.advisor; state.profile.studentType = 'normal';
    assert.equal((await request(own)).body.data.student.assignedAdvisor, null);
  });
});
