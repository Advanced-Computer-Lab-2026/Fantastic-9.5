import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { ScheduleTemplate } from '../src/models/ScheduleTemplate.js';
import { deleteOffering, deleteSlot } from '../src/services/offering.service.js';

const query = (value) => ({ select() { return this; }, populate() { return this; },
  lean: async () => structuredClone(value) });
const course = { code: 'CSEN 102', creditHours: 4, lectureHours: 2, tutorialHours: 2, labHours: 0 };
const offering = (assigned) => ({ _id: 'o1', course, term: { _id: 't1' }, isPublished: true,
  slots: [
    { _id: 's-lec', type: 'lecture', groupNumber: 1, capacity: 30, assignedCount: assigned, sessions: [] },
    { _id: 's-tut', type: 'tutorial', groupNumber: 1, capacity: 30, assignedCount: 0, sessions: [] },
  ] });

function setup(t, assigned) {
  const calls = { template: [], offering: [] };
  t.mock.method(mongoose.connection, 'transaction', async (work) => work({}));
  t.mock.method(CourseOffering, 'findById', () => query(offering(assigned)));
  t.mock.method(CourseOffering, 'deleteOne', async (...args) => { calls.offering.push(['deleteOne', ...args]); return { deletedCount: 1 }; });
  t.mock.method(CourseOffering, 'updateOne', async (...args) => { calls.offering.push(['updateOne', ...args]); return { matchedCount: 1 }; });
  t.mock.method(ScheduleTemplate, 'updateMany', async (...args) => { calls.template.push(args); return {}; });
  return calls;
}

test('User story 26 delete a course offering or one of its slots (isolated database mocks)', async (t) => {
  await t.test('blocks deleting an offering while students are assigned', async (t) => {
    const calls = setup(t, 3);
    await assert.rejects(() => deleteOffering('o1'), /3 students are still assigned/);
    assert.equal(calls.offering.length, 0);
  });

  await t.test('deletes an unassigned offering and removes it from templates, which are unpublished', async (t) => {
    const calls = setup(t, 0);
    assert.deepEqual(await deleteOffering('o1'), { id: 'o1' });
    assert.equal(calls.offering[0][0], 'deleteOne');
    assert.deepEqual(calls.template[0][1], { $pull: { entries: { offering: 'o1' } }, $set: { isPublished: false } });
  });

  await t.test('blocks deleting a slot with assigned students', async (t) => {
    const calls = setup(t, 2);
    await assert.rejects(() => deleteSlot('o1', 's-lec'), /2 students are still assigned/);
    assert.equal(calls.offering.length, 0);
  });

  await t.test('deletes an unassigned slot, unpublishes an offering left without a required type and clears templates', async (t) => {
    const calls = setup(t, 0);
    await deleteSlot('o1', 's-lec');
    const [, filter, update] = calls.offering[0];
    assert.deepEqual(update.$pull, { slots: { _id: 's-lec' } });
    assert.deepEqual(update.$set, { isPublished: false });
    assert.equal(filter.slots.$elemMatch.assignedCount, 0);
    assert.equal(calls.template.length, 3);
    assert.deepEqual(calls.template[0][1].$unset, { 'entries.$[entry].lectureSlot': '' });
  });
});
