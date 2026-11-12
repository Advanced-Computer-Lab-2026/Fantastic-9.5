import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { graduationPlanFixture, ids } from './helpers/graduationPlanFixture.js';

// Query chain for the service's find calls: every builder step returns the chain, lean() resolves the value.
const chain = (value) => { const q = { populate: () => q, sort: () => q, select: () => q, lean: async () => value }; return q; };

test('Requirement 114 an advising student views their accepted graduation plan (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'my-graduation-plan-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function call({ actor = ids.student, authenticated = true } = {}) {
    const headers = authenticated ? { Cookie: `session=${signSessionToken(actor)}` } : {};
    const response = await fetch(`${base}/api/graduation-plans/mine`, { headers });
    return { status: response.status, body: await response.json() };
  }
  const acceptedPlan = (state, fields = {}) => ({
    _id: '64b000000000000000000009', student: ids.student, createdBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'a@x' },
    terms: [{ academicYear: '2026/2027', season: 'spring', courses: [state.byCode['CSEN 201']._id, state.byCode['CSEN 202']._id] },
      { academicYear: '2026/2027', season: 'summer', courses: [state.byCode['CSEN 401']._id] }],
    exitExamRequest: null, submittedAt: new Date('2026-03-01'), decision: 'accepted', decisionNote: 'Private note for the Advisor',
    decidedBy: ids.coordinator, decidedAt: new Date('2026-03-02'), __v: 3, ...fields,
  });
  const mockCourses = (t, state) => t.mock.method(Course, 'find', () => chain(state.courses));

  await t.test('requires a session and a student who is an advising student', async (t) => {
    graduationPlanFixture(t);
    const find = t.mock.method(GraduationPlan, 'findOne', () => chain(null));
    assert.equal((await call({ authenticated: false })).status, 401);
    for (const actor of [ids.advisor, ids.coordinator]) assert.equal((await call({ actor })).status, 403);
    const normal = await call({ actor: ids.normal });
    assert.equal(normal.status, 403);
    assert.match(normal.body.error.message, /advising students/);
    assert.equal(find.mock.callCount(), 0);
  });

  await t.test('without an accepted plan the student sees none, and only accepted plans are ever looked up', async (t) => {
    graduationPlanFixture(t);
    const find = t.mock.method(GraduationPlan, 'findOne', () => chain(null));
    const result = await call();
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data, { plan: null });
    const [filter] = find.mock.calls[0].arguments;
    assert.equal(filter.student, ids.student);
    assert.equal(filter.decision, 'accepted');
    assert.deepEqual(filter.submittedAt, { $ne: null });
  });

  await t.test('an accepted plan lists its terms and courses without the Coordinator note or internal fields', async (t) => {
    const state = graduationPlanFixture(t);
    t.mock.method(GraduationPlan, 'findOne', () => chain(acceptedPlan(state)));
    mockCourses(t, state);
    const result = await call();
    assert.equal(result.status, 200);
    const { plan } = result.body.data;
    assert.deepEqual(plan.terms.map((term) => [term.season, term.creditHours, term.courses.map((course) => course.code)]),
      [['spring', 12, ['CSEN 201', 'CSEN 202']], ['summer', 4, ['CSEN 401']]]);
    assert.equal(plan.advisor.fullName, 'Amr Talaat');
    assert.equal(plan.exitExamCourse, null);
    const text = JSON.stringify(result.body);
    assert.equal(text.includes('Private note for the Advisor'), false);
    for (const hidden of ['decisionNote', 'decidedBy', 'version', '__v']) assert.equal(text.includes(hidden), false, hidden);
  });

  await t.test('a course replaced by an approved exit exam is named on the plan', async (t) => {
    const state = graduationPlanFixture(t);
    t.mock.method(GraduationPlan, 'findOne', () => chain(acceptedPlan(state, { exitExamRequest: '690000000000000000000001' })));
    mockCourses(t, state);
    t.mock.method(ExitExamRequest, 'findById', () => chain({ course: { _id: state.byCode['MATH 301']._id, code: 'MATH 301', name: 'MATH 301 course' } }));
    const result = await call();
    assert.deepEqual(result.body.data.plan.exitExamCourse, { code: 'MATH 301', name: 'MATH 301 course' });
  });
});
