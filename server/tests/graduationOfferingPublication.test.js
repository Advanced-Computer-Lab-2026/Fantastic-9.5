import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createPlan, getPlanningOptions, submitPlan, updatePlan,
} from '../src/services/graduationPlan.service.js';
import { suggestPlan } from '../src/services/graduationPlanSuggestion.service.js';
import { checkPlacement, planFromTerms, planIndex, submitReadiness, whatFits } from '../../client/src/utils/planRules.js';
import { graduationPlanFixture, ids, validPlan } from './helpers/graduationPlanFixture.js';

const actor = { id: ids.advisor, role: 'advisor' };
const spring = { _id: '670000000000000000000002', academicYear: '2026/2027', season: 'spring' };

function setup(t) {
  const state = graduationPlanFixture(t);
  state.upcomingTerms.push(spring);
  const add = (code, isPublished) => {
    state.offerings.push({ course: state.byCode[code]._id, term: spring._id, isPublished });
  };
  return { state, add };
}

test('planner options expose only published courses for the configured term and still support unconfigured future seasons', async t => {
  const { state, add } = setup(t);
  add('CSEN 201', true);
  add('CSEN 202', false);
  const options = await getPlanningOptions(ids.student, actor);
  assert.deepEqual(options.terms[0].publishedCourseIds, [state.byCode['CSEN 201']._id]);
  assert.equal(options.terms[1].publishedCourseIds, undefined);
  const index = planIndex(options);
  const plan = { assignments: {} };
  const first = index.stops[0];
  const [published, unpublished] = ['CSEN 201', 'CSEN 202'].map(code => index.courseById.get(state.byCode[code]._id));
  assert.ok(checkPlacement(index, plan, published, first).ok);
  assert.match(checkPlacement(index, plan, unpublished, first).reason, /No published offering/);
  assert.ok(!whatFits(index, plan, first).includes(unpublished));
  assert.ok(checkPlacement(index, plan, unpublished, index.stops[3]).ok);
  assert.match(submitReadiness(index, planFromTerms(index, [{ ...spring, courses: [unpublished.id] }])).problems[0],
    /no published offering/);
  await assert.rejects(createPlan(ids.student, [{ ...spring, courses: [unpublished.id] }], actor), /no published offering/);
  assert.equal(state.created.length, 0);
});

test('an empty configured term is distinct from an unconfigured season and is skipped in suggestions', async t => {
  const { state, add } = setup(t);
  add('CSEN 911', false);
  const options = await getPlanningOptions(ids.student, actor);
  assert.deepEqual(options.terms[0].publishedCourseIds, []);
  const suggestion = await suggestPlan(ids.student, [{ ...spring, courses: [state.byCode['CSEN 911']._id] }], actor);
  assert.equal(suggestion.terms.some(term => term.academicYear === spring.academicYear && term.season === spring.season), false);
  assert.equal(suggestion.droppedElectives.length, 1);
  assert.match(suggestion.droppedElectives[0], /CSEN 911.*no published offering/);
  assert.ok(suggestion.terms.some(term => term.academicYear === '2027/2028' && term.season === 'spring'
    && term.courses.includes(state.byCode['CSEN 201']._id)));
});

test('unpublishing after a draft is created blocks later update and submission until republished', async t => {
  const { state, add } = setup(t);
  const { terms } = validPlan(state);
  for (const code of ['CSEN 201', 'MATH 301', 'CSEN 911']) add(code, true);
  const { plan } = await createPlan(ids.student, terms, actor);
  state.plans.push(state.created[0]);
  state.offerings[0].isPublished = false;
  const reopened = await getPlanningOptions(ids.student, actor);
  assert.ok(reopened.plan.issues.some(issue => /CSEN 201 has no published offering/.test(issue)));
  await assert.rejects(updatePlan(plan.id, { terms, expectedVersion: plan.version }, actor), /no published offering/);
  await assert.rejects(submitPlan(plan.id, plan.version, actor), /no published offering/);
  assert.equal(state.plans[0].submittedAt, null);
  state.offerings[0].isPublished = true;
  const submitted = await submitPlan(plan.id, plan.version, actor);
  assert.ok(submitted.plan.submittedAt);
});
