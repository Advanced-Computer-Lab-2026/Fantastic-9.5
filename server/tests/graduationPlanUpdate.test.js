import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { addDraft, graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

test('Requirement 104 update my draft graduation plan (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'graduation-plan-update-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function update(planId, body, actor = ids.advisor) {
    const response = await fetch(`${base}/api/graduation-plans/${planId}`, {
      method: 'PUT', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(actor)}` },
    });
    return { status: response.status, body: await response.json() };
  }
  // Moves CSEN 202 from Spring 2027/2028 into Spring 2026/2027 (still within every rule).
  function editedTerms(state) {
    const terms = validPlan(state).terms;
    terms[0].courses.push(terms[3].courses[0]);
    return terms.slice(0, 3);
  }

  await t.test('the creator updates their draft and its version advances', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    const result = await update(draft._id, { terms: editedTerms(state), expectedVersion: 0 });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(state.updates.length, 1);
    assert.deepEqual(draft.terms.map((term) => term.courses.length), [4, 1, 2]);
    assert.equal(result.body.data.plan.version, 1);
    assert.equal(result.body.data.plan.submittedAt, null);
    const again = await update(draft._id, { terms: validPlan(state).terms, expectedVersion: 1 });
    assert.equal(again.status, 200); assert.equal(again.body.data.plan.version, 2);
  });

  await t.test('options return the version needed to update', async (t) => {
    const state = graduationPlanFixture(t); addDraft(state, { version: 3 });
    const response = await fetch(`${base}/api/graduation-plans/students/${ids.student}/options`,
      { headers: { Cookie: `session=${signSessionToken(ids.advisor)}` } });
    assert.equal((await response.json()).data.plan.version, 3);
  });

  await t.test('a submitted plan cannot be updated', async (t) => {
    const state = graduationPlanFixture(t); const plan = addDraft(state, { submittedAt: new Date('2026-11-01') });
    const result = await update(plan._id, { terms: editedTerms(state), expectedVersion: 0 });
    assert.equal(result.status, 409); assert.match(result.body.error.message, /submitted, so it can no longer be updated/);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('a plan submitted between reading and writing is not overwritten', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    state.beforeUpdate = () => { draft.submittedAt = new Date(); };
    const result = await update(draft._id, { terms: editedTerms(state), expectedVersion: 0 });
    assert.equal(result.status, 409); assert.match(result.body.error.message, /submitted/);
    assert.equal(state.updates.length, 0);
  });

  await t.test('another Advisor cannot see or update the draft', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    const result = await update(draft._id, { terms: editedTerms(state), expectedVersion: 0 }, ids.otherAdvisor);
    assert.equal(result.status, 404);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
    assert.equal((await update('680000000000000000000099', { terms: editedTerms(state), expectedVersion: 0 })).status, 404);
  });

  await t.test('only active Advisors may update', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { createdBy: ids.removedAdvisor });
    assert.equal((await update(draft._id, { terms: editedTerms(state), expectedVersion: 0 }, ids.coordinator)).status, 403);
    assert.equal((await update(draft._id, { terms: editedTerms(state), expectedVersion: 0 }, ids.removedAdvisor)).status, 403);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('a stale version is rejected without writing', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { version: 2 });
    const result = await update(draft._id, { terms: editedTerms(state), expectedVersion: 1 });
    assert.equal(result.status, 409); assert.match(result.body.error.message, /changed in another tab/);
    assert.equal(GraduationPlan.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('an update may leave the draft unfinished and reports what is missing', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    const result = await update(draft._id, { terms: validPlan(state).terms.slice(0, 3), expectedVersion: 0 });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.data.plan.issues.some((item) => item.includes('Still unassigned: CSEN 202')));
    assert.equal(draft.terms.length, 3);
  });

  await t.test('updates still reject wrong placements without writing', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    const terms = validPlan(state).terms;
    terms[1] = { academicYear: '2028/2029', season: 'spring', courses: terms[1].courses };
    const result = await update(draft._id, { terms, expectedVersion: 0 });
    assert.equal(result.status, 400); assert.match(JSON.stringify(result.body), /CSEN 401 is offered only in Summer/);
    assert.equal(state.updates.length, 0);
    assert.deepEqual(draft.terms, validPlan(state).terms);
  });

  for (const [label, body] of [
    ['a student field', (state) => ({ terms: editedTerms(state), expectedVersion: 0, student: ids.normal })],
    ['a creator field', (state) => ({ terms: editedTerms(state), expectedVersion: 0, createdBy: ids.otherAdvisor })],
    ['no version', (state) => ({ terms: editedTerms(state) })],
    ['a negative version', (state) => ({ terms: editedTerms(state), expectedVersion: -1 })],
    ['no terms', () => ({ terms: [], expectedVersion: 0 })],
  ]) {
    await t.test(`rejects ${label} before reaching the service`, async (t) => {
      const state = graduationPlanFixture(t); const draft = addDraft(state);
      assert.equal((await update(draft._id, body(state))).status, 400);
      assert.equal(GraduationPlan.findById.mock.callCount(), 0);
    });
  }
  await t.test('rejects a malformed plan id', async (t) => {
    const state = graduationPlanFixture(t);
    assert.equal((await update('not-a-plan', { terms: editedTerms(state), expectedVersion: 0 })).status, 400);
  });
});
