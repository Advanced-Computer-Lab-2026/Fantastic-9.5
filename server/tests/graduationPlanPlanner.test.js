import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';
import { graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

// The metro-line planner's server side: "Suggest plan" (#103), locked stops, and the Coordinator's
// filters (#111) and search (#112) over submitted plans.
test('Graduation planner: suggestion, locks, filters and search (isolated database mocks)', async (t) => {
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

  await t.test('locked stops and placed electives stay; nothing is added to a locked stop', async (t) => {
    const state = graduationPlanFixture(t);
    const id = (code) => state.byCode[code]._id;
    const terms = [
      { academicYear: '2026/2027', season: 'spring', courses: [id('CSEN 911')], locked: true },
      { academicYear: '2027/2028', season: 'winter', courses: [id('CSEN 912'), id('CSEN 301')] },
    ];
    const { data } = (await request({ path: suggestPath, method: 'POST', body: { terms } })).body;
    const placed = codesByTerm(state, data.terms);
    assert.deepEqual(placed['spring 2026/2027'], ['CSEN 911']);
    assert.equal(data.terms[0].locked, true);
    // CSEN 301 was not locked, so it moves after CSEN 201, which now waits for the next Spring.
    assert.deepEqual(placed['spring 2027/2028'], ['CSEN 201', 'CSEN 202']);
    assert.deepEqual(placed['winter 2027/2028'], ['CSEN 912', 'MATH 301']);
    assert.deepEqual(placed['winter 2028/2029'], ['CSEN 301']);
  });

  await t.test('a failed course with an approved exit exam is left out of the suggestion', async (t) => {
    const state = graduationPlanFixture(t);
    state.exams.push({ _id: '690000000000000000000009', student: ids.student, course: state.byCode['MATH 301']._id,
      decision: 'approved', reason: 'Not offered in time' });
    const { data } = (await request({ path: suggestPath, method: 'POST', body: { terms: [] } })).body;
    assert.ok(!Object.values(codesByTerm(state, data.terms)).flat().includes('MATH 301'));
  });

  await t.test('suggestion requires an active Advisor and well-formed terms', async (t) => {
    graduationPlanFixture(t);
    assert.equal((await request({ path: suggestPath, method: 'POST', body: { terms: [] }, actor: ids.coordinator })).status, 403);
    assert.equal((await request({ path: suggestPath, method: 'POST', body: { terms: [] }, actor: ids.removedAdvisor })).status, 403);
    const bad = await request({ path: suggestPath, method: 'POST',
      body: { terms: [{ academicYear: '2026/2027', season: 'spring', courses: [], locked: 'yes' }] } });
    assert.equal(bad.status, 400);
    // An empty stop is allowed only when it is locked.
    const empty = await request({ path: suggestPath, method: 'POST',
      body: { terms: [{ academicYear: '2026/2027', season: 'spring', courses: [] }] } });
    assert.equal(empty.status, 400);
  });

  await t.test('a lock is saved with the draft and returned by the options', async (t) => {
    const state = graduationPlanFixture(t);
    const plan = validPlan(state);
    plan.terms[0].locked = true;
    const created = await request({ path: '/api/graduation-plans', method: 'POST', body: plan });
    assert.equal(created.status, 201);
    assert.equal(state.created[0].terms[0].locked, true);
    assert.equal(state.created[0].terms[1].locked, undefined);
    assert.deepEqual(created.body.data.plan.terms.map((term) => term.locked), [true, false, false, false]);
  });

  await t.test('filters and search narrow submitted plans, never reveal drafts, and reject bad input', async (t) => {
    graduationPlanFixture(t);
    const filters = [];
    t.mock.method(Course, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
    t.mock.method(User, 'find', (filter) => {
      const advisors = [{ _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' }];
      const words = filter.$and ?? [];
      const found = advisors.filter((user) => words.every(({ $or }) => $or.some((clause) =>
        Object.entries(clause).every(([field, pattern]) => pattern.test(user[field])))));
      const q = { select: () => q, sort: () => q, lean: async () => found };
      return q;
    });
    t.mock.method(GraduationPlan, 'find', (filter) => {
      filters.push(filter);
      const q = { populate: () => q, sort: () => q, select: () => q, lean: async () => [] };
      return q;
    });
    const path = '/api/graduation-plans/submitted';

    const filtered = await request({ path: `${path}?status=accepted&advisor=${ids.otherAdvisor}&submittedFrom=2026-03-01&submittedTo=2026-03-31`,
      actor: ids.coordinator });
    assert.equal(filtered.status, 200);
    const [visible, status, advisor, dates] = filters[0].$and;
    assert.deepEqual(visible, { submittedAt: { $ne: null } });
    assert.deepEqual(status, { submittedAt: { $ne: null }, decision: 'accepted' });
    assert.deepEqual(advisor, { createdBy: ids.otherAdvisor });
    assert.ok(dates.submittedAt.$gte < dates.submittedAt.$lt);

    await request({ path: `${path}?q=64-101`, actor: ids.coordinator });
    assert.deepEqual(filters[1].$and[1].$or[0].student.$in, [ids.student]);
    await request({ path: `${path}?q=${encodeURIComponent('amr talaat')}`, actor: ids.coordinator });
    assert.deepEqual(filters[2].$and[1].$or[1].createdBy.$in, [ids.advisor]);
    await request({ path: `${path}?q=amr.talaat%40guc`, actor: ids.coordinator });
    assert.deepEqual(filters[3].$and[1].$or[1].createdBy.$in, [ids.advisor]);

    // Rejected plans are private drafts again: the Coordinator cannot list them.
    assert.equal((await request({ path: `${path}?status=rejected`, actor: ids.coordinator })).status, 400);
    // An Advisor's filters stay inside their own plans; the Advisor filter is ignored for them.
    await request({ path: `${path}?status=rejected&advisor=${ids.otherAdvisor}` });
    assert.deepEqual(filters.at(-1).$and, [
      { createdBy: ids.advisor, $or: [{ submittedAt: { $ne: null } }, { decision: 'rejected' }] },
      { submittedAt: null, decision: 'rejected' },
    ]);

    for (const query of ['status=draft', 'submittedFrom=03-01-2026', 'submittedFrom=2026-04-01&submittedTo=2026-03-01',
      'advisor=nope', 'sort=name', `q=${'x'.repeat(101)}`]) {
      assert.equal((await request({ path: `${path}?${query}`, actor: ids.coordinator })).status, 400, query);
    }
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
