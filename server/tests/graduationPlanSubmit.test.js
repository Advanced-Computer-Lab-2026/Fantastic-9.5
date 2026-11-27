import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { addDraft, graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

test('Requirement 107 submit a finalized graduation plan (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'graduation-plan-submit-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function call(path, { method = 'POST', body, actor = ids.advisor } = {}) {
    const response = await fetch(base + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(actor)}` },
    });
    return { status: response.status, body: await response.json() };
  }
  const submit = (plan, body = { expectedVersion: plan.__v ?? 0 }, actor) => call(`/api/graduation-plans/${plan._id}/submit`, { body, actor });
  const withoutCourse = (state, code) => validPlan(state).terms
    .map((term) => ({ ...term, courses: term.courses.filter((id) => id !== state.byCode[code]._id) }))
    .filter((term) => term.courses.length);

  await t.test('the creator submits a complete draft and it becomes read-only', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    const result = await submit(draft);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(draft.submittedAt instanceof Date);
    assert.equal(result.body.data.plan.version, 1);
    assert.ok(result.body.data.plan.submittedAt);
    const edit = await call(`/api/graduation-plans/${draft._id}`, { method: 'PUT', body: { terms: validPlan(state).terms, expectedVersion: 1 } });
    assert.equal(edit.status, 409);
    assert.equal((await call(`/api/graduation-plans/${draft._id}?expectedVersion=1`, { method: 'DELETE' })).status, 409);
    assert.equal((await submit(draft, { expectedVersion: 1 })).status, 409);
  });

  await t.test('a plan the Coordinator rejected is corrected and resubmitted, clearing the old decision (#113)', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    Object.assign(draft, { decision: 'rejected', decisionNote: 'Move MATH 301 earlier', decidedBy: ids.coordinator,
      decidedAt: new Date('2026-03-02'), decisionHistory: [{ decision: 'rejected', note: 'Move MATH 301 earlier' }] });
    const result = await submit(draft);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(draft.submittedAt instanceof Date);
    assert.equal(draft.decision, null);
    assert.equal(draft.decisionNote, null);
    assert.equal(draft.decidedAt, null);
    assert.equal(result.body.data.plan.decision, null);
    assert.equal(draft.decisionHistory.length, 1);
  });

  await t.test('an Advisor cannot start another plan once theirs is submitted or accepted', async (t) => {
    const state = graduationPlanFixture(t); const plan = addDraft(state);
    plan.submittedAt = new Date('2026-03-01');
    const create = () => call('/api/graduation-plans', { body: validPlan(state) });
    const waiting = await create();
    assert.equal(waiting.status, 409);
    assert.match(waiting.body.error.message, /awaiting the Coordinator/);
    plan.decision = 'accepted';
    const accepted = await create();
    assert.equal(accepted.status, 409);
    assert.match(accepted.body.error.message, /accepted your graduation plan/);
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
  });

  await t.test('an unfinished draft cannot be submitted and lists what is missing', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    draft.terms = withoutCourse(state, 'CSEN 202');
    const result = await submit(draft);
    assert.equal(result.status, 400);
    assert.match(JSON.stringify(result.body), /Still unassigned: CSEN 202/);
    assert.equal(draft.submittedAt, null);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('an unfinished plan is called unfinished, not broken (#107)', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    // Two things left: CSEN 202 has no term, and one elective is missing.
    draft.terms = withoutCourse(state, 'CSEN 202').map((term) => ({ ...term,
      courses: term.courses.filter((id) => id !== state.byCode['CSEN 911']._id) })).filter((term) => term.courses.length);
    const result = await submit(draft);
    assert.equal(result.status, 400);
    assert.match(result.body.error.message, /not finished yet: 2 items still need attention/);
    assert.doesNotMatch(result.body.error.message, /breaks/);
    assert.equal(result.body.error.details.length, 2);

    const one = graduationPlanFixture(t); const single = addDraft(one);
    single.terms = withoutCourse(one, 'CSEN 202');
    const only = await submit(single);
    assert.match(only.body.error.message, /^This graduation plan is not finished yet\. Assign every remaining course to a term\. Still unassigned: CSEN 202\.$/);
  });

  await t.test('a prerequisite still missing from the plan blocks submission', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    draft.terms = withoutCourse(state, 'CSEN 201');
    const result = await submit(draft);
    assert.equal(result.status, 400);
    assert.match(JSON.stringify(result.body), /CSEN 301 in Winter 2027\/2028 needs CSEN 201/);
    assert.equal(draft.submittedAt, null);
  });

  await t.test('the only unassigned failed course may be left out when its exit exam is approved', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    draft.terms = withoutCourse(state, 'MATH 301');
    state.exams.push({ _id: '690000000000000000000001', student: ids.student, course: state.byCode['MATH 301']._id, decision: null });
    assert.equal((await submit(draft)).status, 400);
    state.exams[0].decision = 'approved';
    const result = await submit(draft);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(draft.exitExamRequest, '690000000000000000000001');
  });

  await t.test('an approved exit exam does not excuse any other unassigned course', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    draft.terms = withoutCourse(state, 'MATH 301').map((term) => ({ ...term,
      courses: term.courses.filter((id) => id !== state.byCode['CSEN 202']._id) })).filter((term) => term.courses.length);
    state.exams.push({ _id: '690000000000000000000001', student: ids.student, course: state.byCode['MATH 301']._id, decision: 'approved' });
    const result = await submit(draft);
    assert.equal(result.status, 400); assert.match(JSON.stringify(result.body), /Still unassigned: CSEN 202\./);
  });

  await t.test('only the creator may submit, and only while still in the advising system', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    assert.equal((await submit(draft, undefined, ids.otherAdvisor)).status, 404);
    assert.equal((await submit(draft, undefined, ids.coordinator)).status, 403);
    const removedDraft = addDraft(state, { createdBy: ids.removedAdvisor });
    removedDraft.student = ids.normal;
    assert.equal((await submit(removedDraft, undefined, ids.removedAdvisor)).status, 403);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('a stale version or a plan submitted meanwhile is not resubmitted', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { version: 2 });
    const stale = await submit(draft, { expectedVersion: 1 });
    assert.equal(stale.status, 409); assert.match(stale.body.error.message, /changed in another tab/);
    state.beforeUpdate = () => { draft.submittedAt = new Date('2026-11-09'); };
    const raced = await submit(draft);
    assert.equal(raced.status, 409); assert.match(raced.body.error.message, /already been submitted/);
    assert.equal(state.updates.length, 0);
  });

  await t.test('only one plan per student can await the Coordinator decision', async (t) => {
    const state = graduationPlanFixture(t);
    addDraft(state, { createdBy: ids.otherAdvisor, submittedAt: new Date('2026-11-01') });
    const draft = addDraft(state);
    const result = await submit(draft);
    assert.equal(result.status, 409); assert.match(result.body.error.message, /Another graduation plan for this student/);
    assert.equal(draft.submittedAt, null);
  });

  await t.test('after submitting, the Advisor sees the plan read-only and cannot start another', async (t) => {
    const state = graduationPlanFixture(t); const submitted = addDraft(state, { submittedAt: new Date('2026-11-01') });
    const options = await call(`/api/graduation-plans/students/${ids.student}/options`, { method: 'GET' });
    assert.equal(options.body.data.plan.id, submitted._id);
    assert.ok(options.body.data.plan.submittedAt); assert.deepEqual(options.body.data.plan.issues, []);
    const create = await call('/api/graduation-plans', { body: validPlan(state) });
    assert.equal(create.status, 409); assert.match(create.body.error.message, /awaiting the Coordinator/);
    assert.equal(GraduationPlan.create.mock.callCount(), 0);
    const other = await call(`/api/graduation-plans/students/${ids.student}/options`, { method: 'GET', actor: ids.otherAdvisor });
    assert.equal(other.body.data.plan, null);
  });

  for (const [label, body, planId] of [
    ['extra fields', { expectedVersion: 0, terms: [] }],
    ['a missing version', {}],
    ['a negative version', { expectedVersion: -1 }],
    ['a malformed plan id', { expectedVersion: 0 }, 'not-a-plan'],
  ]) {
    await t.test(`rejects ${label} before reaching the service`, async (t) => {
      const state = graduationPlanFixture(t); const draft = addDraft(state);
      assert.equal((await call(`/api/graduation-plans/${planId ?? draft._id}/submit`, { body })).status, 400);
      assert.equal(GraduationPlan.findById.mock.callCount(), 0);
    });
  }
});
