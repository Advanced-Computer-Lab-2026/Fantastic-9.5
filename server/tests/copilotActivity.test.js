// Copilot activity (Coordinator): access, derived preference shares and changes made after applying.
import test from 'node:test';
import assert from 'node:assert/strict';
import { changeSinceApplying, getCopilotActivityRun, listCopilotActivity, metShare } from '../src/services/copilotActivity.service.js';
import { validateActivityQuery } from '../src/middleware/copilotValidation.js';
import { BadRequestError } from '../src/utils/errors.js';

const option = {
  optionId: 'A',
  summary: { met: ['pref-0', 'pref-1'], missed: ['pref-2'] },
  courses: [
    { offering: 'o1', code: 'CSEN 301', groups: [{ type: 'lecture', slotId: 's1', groupNumber: 1 }, { type: 'tutorial', slotId: 's2', groupNumber: 2 }] },
    { offering: 'o2', code: 'MATH 501', groups: [{ type: 'lecture', slotId: 's3', groupNumber: 1 }] },
  ],
};

test('only Coordinators can see Copilot activity', async () => {
  await assert.rejects(listCopilotActivity({}, { id: 'a', role: 'advisor' }), (error) => error.statusCode === 403);
  await assert.rejects(getCopilotActivityRun('x', { id: 'a', role: 'advisor' }), (error) => error.statusCode === 403);
});

test('the preference share uses the applied option, else option A', () => {
  const other = { ...option, optionId: 'B', summary: { met: [], missed: ['pref-0'] } };
  assert.equal(metShare({ options: [option, other], appliedOptionId: null }), 2 / 3);
  assert.equal(metShare({ options: [option, other], appliedOptionId: 'B' }), 0);
  assert.equal(metShare({ options: [] }), null);
  assert.equal(metShare({ options: [{ ...option, summary: { met: [], missed: [] } }] }), null);
});

test('a draft left as applied reports no changes', () => {
  const schedule = { entries: [{ offering: 'o1', lectureSlot: 's1', tutorialSlot: 's2' }, { offering: 'o2', lectureSlot: 's3' }] };
  assert.deepEqual(changeSinceApplying(option, schedule, new Map()),
    { status: 'keptAsApplied', addedCourses: [], removedCourses: [], changedGroups: [] });
});

test('changes after applying list added and removed courses and moved groups', () => {
  const schedule = { entries: [{ offering: 'o1', lectureSlot: 's1', tutorialSlot: 's9' }, { offering: 'o3', lectureSlot: 's7' }] };
  const offerings = new Map([
    ['o1', { code: 'CSEN 301', slots: [{ _id: 's9', groupNumber: 1 }] }],
    ['o3', { code: 'DMET 501', slots: [] }],
  ]);
  assert.deepEqual(changeSinceApplying(option, schedule, offerings), {
    status: 'edited', addedCourses: ['DMET 501'], removedCourses: ['MATH 501'], changedGroups: ['CSEN 301 tutorial 2 → 1'],
  });
  assert.equal(changeSinceApplying(option, null, offerings).status, 'draftGone');
});

test('activity filters accept only search, outcome and page', () => {
  const run = (query) => { const req = { query }; validateActivityQuery(req, {}, () => {}); return req.validated; };
  assert.deepEqual(run({ search: ' Layla ', outcome: 'applied', page: '2' }), { search: 'Layla', outcome: 'applied', page: 2 });
  assert.throws(() => run({ outcome: 'done' }), BadRequestError);
  assert.throws(() => run({ page: '0' }), BadRequestError);
  assert.throws(() => run({ sort: 'x' }), BadRequestError);
});
