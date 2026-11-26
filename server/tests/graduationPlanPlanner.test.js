import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';
import { graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

// The metro-line planner's server side: "Suggest plan" (#103) and the Advisor list for the
// Coordinator's filter (#111).
test('Graduation planner: suggestion and Advisor filter options (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'graduation-planner-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function request({ path, method = 'GET', body, actor = ids.advisor } = {}) {
    const headers = { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(actor)}` };
    const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  const suggestPath = `/api/graduation-plans/students/${ids.student}/suggestion`;
  const codesByTerm = (state, terms) => Object.fromEntries(terms.map((term) => [`${term.season} ${term.academicYear}`,
    term.courses.map((id) => state.courses.find((course) => course._id === id).code)]));

  await t.test('suggestion places required courses by prerequisite order, season and cap, and saves nothing', async (t) => {
    const state = graduationPlanFixture(t);
    const result = await request({ path: suggestPath, method: 'POST', body: { terms: [] } });
    assert.equal(result.status, 200);
    assert.deepEqual(codesByTerm(state, result.body.data.terms), {
      'spring 2026/2027': ['CSEN 201', 'CSEN 202', 'MATH 301'],
      'summer 2026/2027': ['CSEN 401'],
      'winter 2027/2028': ['CSEN 301'],
    });
    assert.deepEqual(result.body.data.unplaced, []);
    // Electives are left to the Advisor, so the suggestion is not yet submittable.
    assert.ok(result.body.data.issues.some((issue) => issue.includes('elective')));
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('placed electives stay and every required course is placed again', async (t) => {
    const state = graduationPlanFixture(t);
    const id = (code) => state.byCode[code]._id;
    const terms = [
      { academicYear: '2026/2027', season: 'spring', courses: [id('CSEN 911')] },
      { academicYear: '2027/2028', season: 'winter', courses: [id('CSEN 912'), id('CSEN 301')] },
    ];
    const { data } = (await request({ path: suggestPath, method: 'POST', body: { terms } })).body;
    assert.deepEqual(codesByTerm(state, data.terms), {
      'spring 2026/2027': ['CSEN 911', 'CSEN 201', 'CSEN 202', 'MATH 301'],
      'summer 2026/2027': ['CSEN 401'],
      'winter 2027/2028': ['CSEN 912', 'CSEN 301'],
    });
  });

  await t.test('a failed course with an approved exit exam is left out of the suggestion', async (t) => {
    const state = graduationPlanFixture(t);
    state.exams.push({ _id: '690000000000000000000009', student: ids.student, course: state.byCode['MATH 301']._id,
      decision: 'approved', reason: 'Not offered in time' });
    const { data } = (await request({ path: suggestPath, method: 'POST', body: { terms: [] } })).body;
    assert.ok(!Object.values(codesByTerm(state, data.terms)).flat().includes('MATH 301'));
  });

  await t.test('suggestion requires an active Advisor and well-formed terms', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await request({ path: suggestPath, method: 'POST', body: { terms: [] }, actor: ids.coordinator })).status, 403);
    assert.equal((await request({ path: suggestPath, method: 'POST', body: { terms: [] }, actor: ids.removedAdvisor })).status, 403);
    // Every term sent needs a course, and terms carry no other fields (there are no stop locks).
    const empty = await request({ path: suggestPath, method: 'POST',
      body: { terms: [{ academicYear: '2026/2027', season: 'spring', courses: [] }] } });
    assert.equal(empty.status, 400);
    const extra = await request({ path: suggestPath, method: 'POST',
      body: { terms: [{ academicYear: '2026/2027', season: 'spring', courses: [state.byCode['CSEN 201']._id], locked: true }] } });
    assert.equal(extra.status, 400);
  });

  await t.test('only Coordinators list the Advisors of submitted plans', async (t) => {
    graduationPlanFixture(t);
    t.mock.method(GraduationPlan, 'distinct', async () => [ids.advisor]);
    t.mock.method(User, 'find', () => {
      const q = { select: () => q, sort: () => q, lean: async () => [{ _id: ids.advisor, fullName: 'Amr Talaat', email: 'a@x' }] };
      return q;
    });
    const path = '/api/graduation-plans/submitted/advisors';
    assert.equal((await request({ path })).status, 403);
    const result = await request({ path, actor: ids.coordinator });
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data.advisors, [{ id: ids.advisor, fullName: 'Amr Talaat', email: 'a@x' }]);
  });
});
