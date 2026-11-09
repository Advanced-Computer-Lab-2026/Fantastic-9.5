import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { addDraft, graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

test('Requirement 105 delete my draft graduation plan (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'graduation-plan-delete-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function remove(planId, query = '?expectedVersion=0', actor = ids.advisor) {
    const response = await fetch(`${base}/api/graduation-plans/${planId}${query}`, {
      method: 'DELETE', headers: { Cookie: `session=${signSessionToken(actor)}` },
    });
    return { status: response.status, body: await response.json() };
  }

  await t.test('the creator deletes their draft and can then create a new plan', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { version: 2 });
    const result = await remove(draft._id, '?expectedVersion=2');
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.deletedPlanId, draft._id);
    assert.equal(state.plans.length, 0); assert.equal(state.deleted.length, 1);
    const response = await fetch(`${base}/api/graduation-plans`, {
      method: 'POST', body: JSON.stringify(validPlan(state)),
      headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(ids.advisor)}` },
    });
    assert.equal(response.status, 201);
  });

  await t.test('a submitted plan cannot be deleted', async (t) => {
    const state = graduationPlanFixture(t); const plan = addDraft(state, { submittedAt: new Date('2026-11-01') });
    const result = await remove(plan._id);
    assert.equal(result.status, 409); assert.match(result.body.error.message, /submitted, so it can no longer be deleted/);
    assert.equal(GraduationPlan.deleteOne.mock.callCount(), 0); assert.equal(state.plans.length, 1);
  });

  await t.test('a plan submitted between reading and deleting is kept', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    state.beforeUpdate = () => { draft.submittedAt = new Date(); };
    const result = await remove(draft._id);
    assert.equal(result.status, 409); assert.match(result.body.error.message, /submitted/);
    assert.equal(state.plans.length, 1);
  });

  await t.test('another Advisor cannot see or delete the draft', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state);
    assert.equal((await remove(draft._id, '?expectedVersion=0', ids.otherAdvisor)).status, 404);
    assert.equal((await remove('680000000000000000000099')).status, 404);
    assert.equal(GraduationPlan.deleteOne.mock.callCount(), 0); assert.equal(state.plans.length, 1);
  });

  await t.test('only active Advisors may delete', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { createdBy: ids.removedAdvisor });
    assert.equal((await remove(draft._id, '?expectedVersion=0', ids.coordinator)).status, 403);
    assert.equal((await remove(draft._id, '?expectedVersion=0', ids.removedAdvisor)).status, 403);
    assert.equal(state.plans.length, 1);
  });

  await t.test('a stale version is rejected without deleting', async (t) => {
    const state = graduationPlanFixture(t); const draft = addDraft(state, { version: 1 });
    const result = await remove(draft._id, '?expectedVersion=0');
    assert.equal(result.status, 409); assert.match(result.body.error.message, /changed in another tab/);
    assert.equal(GraduationPlan.deleteOne.mock.callCount(), 0); assert.equal(state.plans.length, 1);
  });

  for (const [label, planId, query] of [
    ['a malformed plan id', 'not-a-plan', '?expectedVersion=0'],
    ['a missing version', '680000000000000000000001', ''],
    ['a negative version', '680000000000000000000001', '?expectedVersion=-1'],
    ['a non-numeric version', '680000000000000000000001', '?expectedVersion=abc'],
    ['extra query fields', '680000000000000000000001', `?expectedVersion=0&createdBy=${ids.otherAdvisor}`],
  ]) {
    await t.test(`rejects ${label} before reaching the service`, async (t) => {
      graduationPlanFixture(t);
      assert.equal((await remove(planId, query)).status, 400);
      assert.equal(GraduationPlan.findById.mock.callCount(), 0);
    });
  }
});
