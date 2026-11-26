import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

test('Requirement 103 create a graduation plan (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'graduation-plan-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  const optionsPath = (student = ids.student) => `/api/graduation-plans/students/${student}/options`;
  async function request({ path = '/api/graduation-plans', method = 'POST', body, actor = ids.advisor, authenticated = true } = {}) {
    const headers = { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: `session=${signSessionToken(actor)}` } : {}) };
    const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  const details = (result) => result.body.error.details ?? [result.body.error.message];
  const mentions = (result, text) => details(result).some((item) => item.includes(text));

  await t.test('requires a session and an Advisor still in the advising system', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await request({ authenticated: false, body: validPlan(state) })).status, 401);
    for (const actor of [ids.coordinator, ids.student]) {
      assert.equal((await request({ actor, body: validPlan(state) })).status, 403);
      assert.equal((await request({ actor, method: 'GET', path: optionsPath() })).status, 403);
    }
    const removed = await request({ actor: ids.removedAdvisor, body: validPlan(state) });
    assert.equal(removed.status, 403); assert.match(removed.body.error.message, /no longer in the advising system/);
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('options list remaining courses, electives and upcoming terms with limits', async (t) => {
    graduationPlanFixture(t);
    const result = await request({ method: 'GET', path: optionsPath() });
    assert.equal(result.status, 200);
    const { data } = result.body;
    assert.deepEqual(data.requiredCourses.map((course) => course.code), ['CSEN 201', 'CSEN 202', 'CSEN 301', 'MATH 301', 'CSEN 401']);
    assert.deepEqual(data.electiveOptions.map((course) => course.code), ['CSEN 911', 'CSEN 912', 'CSEN 913']);
    assert.equal(data.electivesNeeded, 2);
    assert.equal(data.requiredCourses.find((course) => course.code === 'MATH 301').failed, true);
    assert.equal(data.requiredCourses.find((course) => course.code === 'CSEN 201').prerequisites[0].completed, true);
    assert.deepEqual(data.referenceTerm, { academicYear: '2026/2027', season: 'winter' });
    assert.deepEqual(data.terms.slice(0, 3).map((term) => [term.academicYear, term.season, term.creditLimit]),
      [['2026/2027', 'spring', 34], ['2026/2027', 'summer', 12], ['2027/2028', 'winter', 34]]);
    assert.equal(data.terms.length, 12);
    assert.equal(data.plan, null);
  });

  await t.test('probation lowers every term limit', async (t) => {
    const state = graduationPlanFixture(t); state.profiles[0].academicStanding = 'probation';
    const { data } = (await request({ method: 'GET', path: optionsPath() })).body;
    assert.deepEqual(data.terms.slice(0, 2).map((term) => term.creditLimit), [26, 6]);
  });

  await t.test('creates a private draft plan in calendar order', async (t) => {
    const state = graduationPlanFixture(t);
    const plan = validPlan(state); plan.terms.reverse();
    const result = await request({ body: plan });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.equal(GraduationPlan.create.mock.callCount(), 1);
    const [saved] = state.created;
    assert.equal(saved.student, ids.student); assert.equal(saved.createdBy, ids.advisor);
    assert.equal(saved.exitExamRequest, null);
    assert.deepEqual(saved.terms.map((term) => `${term.season} ${term.academicYear}`),
      ['spring 2026/2027', 'summer 2026/2027', 'winter 2027/2028', 'spring 2027/2028']);
    assert.equal(result.body.data.plan.submittedAt, null);
  });

  await t.test('rejects a course outside its offering season', async (t) => {
    const state = graduationPlanFixture(t); const plan = validPlan(state);
    plan.terms[1] = { academicYear: '2027/2028', season: 'summer', courses: plan.terms[1].courses };
    plan.terms[3].courses.push(state.byCode['CSEN 401']._id); plan.terms.splice(1, 1);
    const result = await request({ body: plan });
    assert.equal(result.status, 400); assert.ok(mentions(result, 'CSEN 401 is offered only in Summer'));
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('rejects prerequisites planned in the same or a later term', async (t) => {
    const state = graduationPlanFixture(t); const plan = validPlan(state);
    const id = (code) => state.byCode[code]._id;
    plan.terms[0].courses = [id('MATH 301'), id('CSEN 911')];
    plan.terms[3].courses.push(id('CSEN 201'));
    const result = await request({ body: plan });
    assert.equal(result.status, 400);
    assert.ok(mentions(result, 'CSEN 301 in Winter 2027/2028 needs CSEN 201'));
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('rejects terms above the student credit-hour limit', async (t) => {
    const state = graduationPlanFixture(t); state.profiles[0].academicStanding = 'probation';
    const id = (code) => state.byCode[code]._id;
    const plan = validPlan(state);
    plan.terms[0].courses.push(id('CSEN 202'), id('CSEN 912'), id('CSEN 913'));
    plan.terms[2].courses = [id('CSEN 301')];
    plan.terms.pop();
    const result = await request({ body: plan });
    assert.equal(result.status, 400);
    assert.ok(mentions(result, "Spring 2026/2027 has 32 credit hours, above this student's limit of 26"));
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('a complete plan has nothing left to finish', async (t) => {
    const state = graduationPlanFixture(t);
    const result = await request({ body: validPlan(state) });
    assert.equal(result.status, 201); assert.deepEqual(result.body.data.plan.issues, []);
  });

  await t.test('#106 an unfinished plan is saved as a draft listing what is still missing', async (t) => {
    const state = graduationPlanFixture(t); const plan = validPlan(state);
    plan.terms.pop();
    plan.terms[2].courses.pop();
    const result = await request({ body: plan });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.equal(state.created[0].submittedAt, null);
    const { issues } = result.body.data.plan;
    assert.ok(issues.some((item) => item.includes('Still unassigned: CSEN 202')));
    assert.ok(issues.some((item) => item.includes('Plan exactly 2 electives; this plan has 1')));
  });

  await t.test('#106 a prerequisite not planned yet is unfinished, not an error', async (t) => {
    const state = graduationPlanFixture(t);
    const id = (code) => state.byCode[code]._id;
    const result = await request({ body: { student: ids.student,
      terms: [{ academicYear: '2027/2028', season: 'winter', courses: [id('CSEN 301')] }] } });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.ok(result.body.data.plan.issues.some((item) => item.includes('CSEN 301 in Winter 2027/2028 needs CSEN 201')));
  });

  await t.test('#106 an unfinished draft still rejects wrong placements', async (t) => {
    const state = graduationPlanFixture(t);
    const result = await request({ body: { student: ids.student,
      terms: [{ academicYear: '2026/2027', season: 'spring', courses: [state.byCode['CSEN 401']._id] }] } });
    assert.equal(result.status, 400); assert.match(result.body.error.message, /CSEN 401 is offered only in Summer/);
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('#106 the saved draft shows its remaining issues only to its creator', async (t) => {
    const state = graduationPlanFixture(t);
    const draft = { _id: '680000000000000000000005', student: ids.student, createdBy: ids.advisor, submittedAt: null,
      exitExamRequest: null, __v: 0, terms: [{ academicYear: '2026/2027', season: 'summer', courses: [state.byCode['CSEN 401']._id] }] };
    state.plans.push(draft);
    const own = (await request({ method: 'GET', path: optionsPath() })).body.data.plan;
    assert.equal(own.id, draft._id); assert.ok(own.issues.some((item) => item.includes('Still unassigned')));
    assert.equal((await request({ method: 'GET', path: optionsPath(), actor: ids.otherAdvisor })).body.data.plan, null);
    for (const actor of [ids.coordinator, ids.student]) {
      const hidden = await request({ method: 'GET', path: optionsPath(), actor });
      assert.equal(hidden.status, 403); assert.equal(JSON.stringify(hidden.body).includes(draft._id), false);
    }
  });

  await t.test('rejects finished courses, unknown courses and terms outside the planning window', async (t) => {
    const state = graduationPlanFixture(t);
    const passed = validPlan(state); passed.terms[0].courses.push(state.byCode['CSEN 101']._id);
    assert.ok(mentions(await request({ body: passed }), 'CSEN 101 is already passed or in progress'));
    const unknown = validPlan(state); unknown.terms[0].courses.push('650000000000000000009999');
    assert.ok(mentions(await request({ body: unknown }), 'not in the student\'s CS curriculum'));
    const past = validPlan(state); past.terms.push({ academicYear: '2026/2027', season: 'winter', courses: [] });
    past.terms[4].courses.push(past.terms[3].courses.pop()); past.terms.splice(3, 1);
    assert.ok(mentions(await request({ body: past }), 'Winter 2026/2027 is not one of the next 12 terms'));
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('an approved exit exam replaces the single failed course it covers', async (t) => {
    const state = graduationPlanFixture(t);
    const plan = validPlan(state);
    plan.terms[0].courses = plan.terms[0].courses.filter((course) => course !== state.byCode['MATH 301']._id);
    state.exams.push({ _id: '690000000000000000000001', student: ids.student, course: state.byCode['MATH 301']._id, decision: null });
    const pending = await request({ body: plan });
    assert.equal(pending.status, 201);
    assert.ok(pending.body.data.plan.issues.some((item) => item.includes('Still unassigned: MATH 301')));
    assert.equal(state.created[0].exitExamRequest, null);
    state.created.length = 0;
    state.exams[0].decision = 'approved';
    const result = await request({ body: plan });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.deepEqual(result.body.data.plan.issues, []);
    assert.equal(state.created[0].exitExamRequest, '690000000000000000000001');
    const options = (await request({ method: 'GET', path: optionsPath() })).body.data;
    assert.equal(options.requiredCourses.find((course) => course.code === 'MATH 301').approvedExitExam.id, '690000000000000000000001');
  });

  await t.test('an Advisor keeps one draft per student and sees only their own', async (t) => {
    const state = graduationPlanFixture(t);
    state.plans.push({ _id: '680000000000000000000009', student: ids.student, createdBy: ids.otherAdvisor, submittedAt: null,
      terms: [], exitExamRequest: null });
    assert.equal((await request({ method: 'GET', path: optionsPath() })).body.data.plan, null);
    const otherView = (await request({ method: 'GET', path: optionsPath(), actor: ids.otherAdvisor })).body.data.plan;
    assert.equal(otherView.id, '680000000000000000000009');
    assert.equal((await request({ body: validPlan(state) })).status, 201);
    state.plans.push({ ...state.created[0] });
    const duplicate = await request({ body: validPlan(state) });
    assert.equal(duplicate.status, 409); assert.match(duplicate.body.error.message, /already have a draft/);
    assert.equal(GraduationPlan.create.mock.callCount(), 1);
  });

  await t.test('only advising students who exist can have a plan', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await request({ body: { ...validPlan(state), student: ids.normal } })).status, 400);
    assert.equal((await request({ body: { ...validPlan(state), student: '640000000000000000000099' } })).status, 404);
    assert.equal((await request({ method: 'GET', path: optionsPath('not-an-id') })).status, 400);
    assert.equal((await request({ method: 'GET', path: `${optionsPath()}?createdBy=${ids.otherAdvisor}` })).status, 400);
  });

  for (const [label, mutate] of [
    ['an unexpected field', (body) => { body.createdBy = ids.otherAdvisor; }],
    ['no terms', (body) => { body.terms = []; }],
    ['a malformed academic year', (body) => { body.terms[0].academicYear = '2026/2028'; }],
    ['an unknown season', (body) => { body.terms[0].season = 'autumn'; }],
    ['an empty term', (body) => { body.terms[0].courses = []; }],
    ['a repeated term', (body) => { body.terms[1] = { ...body.terms[0], courses: [body.terms[1].courses[0]] }; }],
    ['a course in two terms', (body) => { body.terms[1].courses.push(body.terms[0].courses[0]); }],
    ['an invalid course id', (body) => { body.terms[0].courses.push('abc'); }],
  ]) {
    await t.test(`rejects ${label} before reaching the service`, async (t) => {
      const state = graduationPlanFixture(t); const body = validPlan(state); mutate(body);
      assert.equal((await request({ body })).status, 400);
      assert.equal(GraduationPlan.exists.mock.callCount(), 0);
      assert.equal(GraduationPlan.create.mock.callCount(), 0);
    });
  }

  await t.test('the pending list and decisions belong to Coordinators, not Advisors (#113)', async (t) => {
    graduationPlanFixture(t);
    const chain = (rows) => { const q = { populate: () => q, sort: () => q, select: () => q, lean: async () => rows }; return q; };
    t.mock.method(GraduationPlan, 'find', () => chain([]));
    assert.equal((await request({ method: 'GET', path: '/api/graduation-plans/pending', actor: ids.advisor })).status, 403);
    assert.equal((await request({ method: 'GET', path: '/api/graduation-plans/pending', actor: ids.student })).status, 403);
    const coordinator = await request({ method: 'GET', path: '/api/graduation-plans/pending', actor: ids.coordinator });
    assert.equal(coordinator.status, 200);
    assert.deepEqual(coordinator.body.data.plans, []);
    const decision = { method: 'PATCH', path: '/api/graduation-plans/64b000000000000000000001/decision',
      body: { decision: 'rejected', responseNote: 'x', expectedVersion: 0 } };
    assert.equal((await request({ ...decision, actor: ids.advisor })).status, 403);
    assert.notEqual((await request({ ...decision, actor: ids.coordinator })).status, 403);
  });
  await t.test('submitted plans: Coordinators see all, Advisors their own and returned ones, never other drafts (#110)', async (t) => {
    const state = graduationPlanFixture(t);
    const submittedAt = new Date('2026-03-01');
    const rows = [
      { _id: 'a1', student: { _id: ids.student, fullName: 'Omar Khaled', email: 'o@x' }, createdBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
        terms: [{ academicYear: '2026/2027', season: 'spring', courses: [state.byCode['CSEN 201']._id] }], submittedAt, decision: null, __v: 1 },
      { _id: 'a2', student: { _id: ids.student, fullName: 'Omar Khaled', email: 'o@x' }, createdBy: { _id: ids.otherAdvisor, fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg' },
        terms: [], submittedAt, decision: 'accepted', decisionNote: 'Good', decidedAt: submittedAt, __v: 2 },
      { _id: 'a3', student: { _id: ids.student, fullName: 'Omar Khaled', email: 'o@x' }, createdBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
        terms: [], submittedAt: null, decision: 'rejected', decisionNote: 'Move MATH 301', decidedAt: submittedAt, __v: 3 },
      { _id: 'a4', student: { _id: ids.normal, fullName: 'Ali Hamdy', email: 'l@x' }, createdBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
        terms: [], submittedAt: null, decision: null, __v: 0 },
    ];
    const filters = [];
    t.mock.method(Course, 'find', () => ({ select: () => ({ lean: async () => [state.byCode['CSEN 201']] }) }));
    t.mock.method(GraduationPlan, 'find', (filter) => {
      filters.push(filter);
      const listed = (row) => (filter.$or ? filter.$or.some((clause) => (clause.decision ? row.decision === clause.decision : row.submittedAt)) : row.submittedAt);
      const result = rows.filter((row) => listed(row) && (!filter.createdBy || row.createdBy._id === filter.createdBy));
      const q = { populate: () => q, sort: () => q, select: () => q, lean: async () => result };
      return q;
    });
    const path = '/api/graduation-plans/submitted';
    assert.equal((await request({ method: 'GET', path, authenticated: false })).status, 401);
    assert.equal((await request({ method: 'GET', path, actor: ids.student })).status, 403);
    assert.equal((await request({ method: 'GET', path, actor: ids.removedAdvisor })).status, 403);

    const all = await request({ method: 'GET', path, actor: ids.coordinator });
    assert.equal(all.status, 200);
    assert.deepEqual(all.body.data.plans.map((plan) => plan.status), ['awaiting_decision', 'accepted']); // no draft, no returned plan
    assert.equal(all.body.data.plans[0].termDetails[0].courses[0].code, 'CSEN 201');
    assert.equal(all.body.data.plans[1].advisor.fullName, 'Rana Mansour');
    assert.deepEqual(filters[0], { submittedAt: { $ne: null } });

    const own = await request({ method: 'GET', path, actor: ids.advisor });
    assert.equal(own.status, 200);
    // Own submitted plan plus own rejected (returned) plan; the other unsubmitted draft and the other Advisor's plan stay out.
    assert.deepEqual(own.body.data.plans.map((plan) => [plan.id, plan.status]), [['a1', 'awaiting_decision'], ['a3', 'rejected']]);
    assert.equal(own.body.data.plans[1].decisionNote, 'Move MATH 301');
    assert.deepEqual(filters[1], { createdBy: ids.advisor, $or: [{ submittedAt: { $ne: null } }, { decision: 'rejected' }] });

    const searched = await request({ method: 'GET', path: `${path}?search=Rana Mansour`, actor: ids.coordinator });
    assert.equal(searched.status, 200);
    assert.deepEqual(searched.body.data.plans.map((plan) => plan.id), ['a2']);

    const searchedByStudentId = await request({ method: 'GET', path: `${path}?search=64-101`, actor: ids.coordinator });
    assert.equal(searchedByStudentId.status, 200);
    assert.deepEqual(searchedByStudentId.body.data.plans.map((plan) => plan.id), ['a1', 'a2']);

    const searchedByAdvisorEmail = await request({
      method: 'GET',
      path: `${path}?search=rana.mansour%40guc.edu.eg`,
      actor: ids.coordinator,
    });
    assert.equal(searchedByAdvisorEmail.status, 200);
    assert.deepEqual(searchedByAdvisorEmail.body.data.plans.map((plan) => plan.id), ['a2']);

    const filtered = await request({
      method: 'GET',
      path: `${path}?status=accepted&advisor=${ids.otherAdvisor}&fromDate=2026-03-01&toDate=2026-03-01`,
      actor: ids.coordinator,
    });
    assert.equal(filtered.status, 200);
    assert.deepEqual(filtered.body.data.plans.map((plan) => plan.id), ['a2']);

    assert.equal((await request({
      method: 'GET', path: `${path}?status=rejected`, actor: ids.coordinator,
    })).status, 400);
    assert.equal((await request({
      method: 'GET', path: `${path}?fromDate=2026-02-31`, actor: ids.coordinator,
    })).status, 400);
  });
});
