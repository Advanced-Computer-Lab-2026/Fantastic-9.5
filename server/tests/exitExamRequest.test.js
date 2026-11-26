import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { signSessionToken } from '../src/services/session.service.js';
import { captureCoordinatorNotifications } from './helpers/coordinatorNotificationCapture.js';
import { graduationPlanFixture, ids } from './helpers/graduationPlanFixture.js';

test('Requirement 108 request an exit exam (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'exit-exam-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function call({ path = '/api/exit-exam-requests', method = 'POST', body, actor = ids.advisor } = {}) {
    const response = await fetch(base + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(actor)}` },
    });
    return { status: response.status, body: await response.json() };
  }
  const options = (actor) => call({ method: 'GET', path: `/api/exit-exam-requests/students/${ids.student}`, actor });
  const reason = 'MATH 301 is offered only in Winter and Spring, and every remaining term is already needed.';
  const requestBody = (state, overrides = {}) => ({ student: ids.student, course: state.byCode['MATH 301']._id,
    reasonType: 'noValidPlacement', reason, ...overrides });
  const failAlso = (state, code) => state.records.push({ course: state.byCode[code]._id, status: 'failed', student: ids.student });

  await t.test('options name the single remaining failed course', async (t) => {
    graduationPlanFixture(t);
    const result = await options();
    assert.equal(result.status, 200);
    assert.equal(result.body.data.eligible, true);
    assert.equal(result.body.data.course.code, 'MATH 301');
    assert.deepEqual(result.body.data.requests, []);
  });

  await t.test('an Advisor requests the exam with the course and an explanation', async (t) => {
    const state = graduationPlanFixture(t);
    const notifications = captureCoordinatorNotifications(t, ids.coordinator);
    const result = await call({ body: requestBody(state) });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].title, 'Exit-exam request needs review');
    assert.deepEqual(notifications[0].related, { kind: 'exitExamRequest', item: state.exams[0]._id });
    const [saved] = state.exams;
    assert.equal(saved.course, state.byCode['MATH 301']._id);
    assert.equal(saved.requestedBy, ids.advisor);
    assert.equal(saved.reasonType, 'noValidPlacement'); assert.equal(saved.reason, reason);
    assert.equal(saved.decision, null);
    assert.equal(result.body.data.request.status, 'pending');
    assert.equal(result.body.data.request.course.code, 'MATH 301');
  });

  await t.test('any active Advisor may request it, not only the assigned one', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await call({ body: requestBody(state), actor: ids.otherAdvisor })).status, 201);
  });

  await t.test('a pending or approved request blocks another; a rejected one does not', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await call({ body: requestBody(state) })).status, 201);
    const duplicate = await call({ body: requestBody(state) });
    assert.equal(duplicate.status, 409); assert.match(duplicate.body.error.message, /already pending or approved/);
    const pendingOptions = (await options()).body.data;
    assert.equal(pendingOptions.eligible, false); assert.match(pendingOptions.message, /already pending/);
    assert.equal(pendingOptions.requests[0].status, 'pending');
    state.exams[0].decision = 'approved';
    assert.equal((await call({ body: requestBody(state) })).status, 409);
    state.exams[0].decision = 'rejected';
    assert.equal((await call({ body: requestBody(state) })).status, 201);
    assert.equal(ExitExamRequest.create.mock.callCount(), 2);
  });

  await t.test('two remaining failed courses are not eligible', async (t) => {
    const state = graduationPlanFixture(t); failAlso(state, 'CSEN 202');
    const view = (await options()).body.data;
    assert.equal(view.eligible, false); assert.equal(view.course, null);
    assert.match(view.message, /exactly one remaining failed course.*has 2: CSEN 202, MATH 301/);
    const result = await call({ body: requestBody(state) });
    assert.equal(result.status, 409);
    assert.equal(ExitExamRequest.create.mock.callCount(), 0);
  });

  await t.test('no remaining failed course is not eligible', async (t) => {
    const state = graduationPlanFixture(t);
    state.records.push({ course: state.byCode['MATH 301']._id, status: 'passed', student: ids.student });
    const view = (await options()).body.data;
    assert.equal(view.eligible, false); assert.match(view.message, /no remaining failed course/);
    assert.equal((await call({ body: requestBody(state) })).status, 409);
  });

  await t.test('a failed elective does not count as the remaining failed course', async (t) => {
    const state = graduationPlanFixture(t); failAlso(state, 'CSEN 911');
    assert.equal((await options()).body.data.course.code, 'MATH 301');
  });

  await t.test('the request must name the student\'s failed course', async (t) => {
    const state = graduationPlanFixture(t);
    const result = await call({ body: requestBody(state, { course: state.byCode['CSEN 201']._id }) });
    assert.equal(result.status, 400); assert.match(result.body.error.message, /Choose MATH 301/);
    assert.equal(ExitExamRequest.create.mock.callCount(), 0);
  });

  await t.test('only active Advisors may request, and only for advising students', async (t) => {
    const state = graduationPlanFixture(t);
    for (const actor of [ids.coordinator, ids.student]) {
      assert.equal((await call({ body: requestBody(state), actor })).status, 403);
      assert.equal((await options(actor)).status, 403);
    }
    assert.equal((await call({ body: requestBody(state), actor: ids.removedAdvisor })).status, 403);
    assert.equal((await call({ body: requestBody(state, { student: ids.normal }) })).status, 400);
    assert.equal((await call({ body: requestBody(state, { student: '640000000000000000000099' }) })).status, 404);
    assert.equal(ExitExamRequest.create.mock.callCount(), 0);
  });

  for (const [label, mutate] of [
    ['an extra field', (body) => { body.decision = 'approved'; }],
    ['an unknown reason type', (body) => { body.reasonType = 'tooHard'; }],
    ['a missing explanation', (body) => { delete body.reason; }],
    ['a too-short explanation', (body) => { body.reason = '  short  '; }],
    ['a too-long explanation', (body) => { body.reason = 'x'.repeat(1001); }],
    ['an invalid course id', (body) => { body.course = 'MATH 301'; }],
  ]) {
    await t.test(`rejects ${label} before reaching the service`, async (t) => {
      const state = graduationPlanFixture(t); const body = requestBody(state); mutate(body);
      assert.equal((await call({ body })).status, 400);
      assert.equal(ExitExamRequest.exists.mock.callCount(), 0);
    });
  }
  await t.test('an Advisor lists only their own requests with status and the Coordinator note', async (t) => {
    const state = graduationPlanFixture(t);
    const rows = [
      { _id: '690000000000000000000002', student: { _id: ids.student, fullName: 'Omar Khaled', email: 'o@x' }, course: state.byCode['MATH 301'],
        requestedBy: { fullName: 'Amr Talaat', email: 'a@x' }, reason, reasonType: 'noValidPlacement', decision: 'rejected',
        responseNote: 'Try the Spring term', decidedAt: new Date('2026-03-02'), createdAt: new Date('2026-03-01'), __v: 1 },
    ];
    const filters = [];
    t.mock.method(ExitExamRequest, 'find', (filter) => {
      filters.push(filter);
      const q = { populate: () => q, sort: () => q, lean: async () => rows };
      return q;
    });
    const path = '/api/exit-exam-requests/mine';
    for (const actor of [ids.coordinator, ids.student, ids.removedAdvisor]) {
      assert.equal((await call({ method: 'GET', path, actor })).status, 403);
    }
    assert.equal(filters.length, 0);
    const result = await call({ method: 'GET', path });
    assert.equal(result.status, 200);
    assert.deepEqual(filters[0], { requestedBy: ids.advisor });
    assert.deepEqual(result.body.data.requests.map((item) => [item.status, item.responseNote, item.student.id]),
      [['rejected', 'Try the Spring term', ids.student]]);
  });

  await t.test('an advising student lists only the requests made for them, with status and the Coordinator response (#115)', async (t) => {
    const state = graduationPlanFixture(t);
    const rows = [
      { _id: '690000000000000000000003', student: ids.student, course: state.byCode['MATH 301'],
        requestedBy: { fullName: 'Amr Talaat', email: 'a@x' }, reason, reasonType: 'noValidPlacement', decision: 'approved',
        responseNote: 'Approved, see your Advisor', decidedAt: new Date('2026-03-02'), createdAt: new Date('2026-03-01'), __v: 1 },
      { _id: '690000000000000000000004', student: ids.student, course: state.byCode['CSEN 201'],
        requestedBy: { fullName: 'Amr Talaat', email: 'a@x' }, reason, reasonType: 'other', decision: null,
        createdAt: new Date('2026-03-03'), __v: 0 },
    ];
    const filters = [];
    t.mock.method(ExitExamRequest, 'find', (filter) => {
      filters.push(filter);
      const q = { populate: () => q, sort: () => q, lean: async () => rows };
      return q;
    });
    const path = '/api/exit-exam-requests/me';
    for (const actor of [ids.advisor, ids.coordinator, ids.normal]) {
      assert.equal((await call({ method: 'GET', path, actor })).status, 403);
    }
    assert.equal(filters.length, 0);
    const result = await call({ method: 'GET', path, actor: ids.student });
    assert.equal(result.status, 200);
    assert.deepEqual(filters[0], { student: ids.student });
    assert.deepEqual(result.body.data.requests.map((item) => [item.status, item.responseNote]),
      [['approved', 'Approved, see your Advisor'], ['pending', null]]);
  });

  await t.test('rejects a malformed student id in options', async (t) => {
    graduationPlanFixture(t);
    assert.equal((await call({ method: 'GET', path: '/api/exit-exam-requests/students/not-an-id' })).status, 400);
  });
});
