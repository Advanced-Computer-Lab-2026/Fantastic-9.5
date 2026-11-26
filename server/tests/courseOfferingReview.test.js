import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { ScheduleTemplate } from '../src/models/ScheduleTemplate.js';
import { getOffering, listOfferings, setPublication, updateOffering, updateSlot } from '../src/services/offering.service.js';

const query = (value) => ({ select() { return this; }, populate() { return this; }, lean: async () => structuredClone(value) });
const meeting = (startMinute, endMinute, room = 'H1') => ({ day: 'saturday', startMinute, endMinute, room });
const group = (id, type, startMinute, endMinute, room = 'H1') => ({ _id: id, type, groupNumber: 1,
  capacity: 30, assignedCount: 0, sessions: [meeting(startMinute, endMinute, room)] });

function fixture(t) {
  const offering = { _id: 'offering', course: { code: 'CSEN 102', name: 'Programming', creditHours: 4,
    lectureHours: 2, tutorialHours: 2, labHours: 0, offeringSeasons: ['winter'], curriculum: [{ major: 'CS', semester: 1 }] },
  term: { _id: 'term', season: 'winter', academicYear: '2026/2027' }, instructors: ['Instructor'],
  eligibleGroups: [{ major: 'CS', semester: 1 }], isPublished: false,
  slots: [group('lecture', 'lecture', 480, 570), group('tutorial', 'tutorial', 720, 810, 'C1')] };
  const other = { _id: 'other', course: { code: 'MATH 103' }, slots: [group('math', 'lecture', 600, 690, 'M1')] };
  const state = { offering, other, others: [], schedules: [], templates: [], dependencies: false, writes: [], matchedCount: 1, reads: [] };
  t.mock.method(CourseOffering, 'findById', () => query(state.offering));
  t.mock.method(CourseOffering, 'find', (filter) => {
    state.reads.push(filter);
    return query(filter._id?.$in ? [state.offering, state.other] : state.others);
  });
  t.mock.method(Schedule, 'find', () => query(state.schedules));
  t.mock.method(ScheduleTemplate, 'find', () => query(state.templates));
  t.mock.method(Schedule, 'exists', async () => state.dependencies ? { _id: 'schedule' } : null);
  t.mock.method(ScheduleTemplate, 'exists', async () => null);
  t.mock.method(CourseOffering, 'updateOne', async (filter, update) => {
    state.writes.push({ filter, update });
    if (state.matchedCount && Object.hasOwn(update.$set, 'isPublished')) state.offering.isPublished = update.$set.isPublished;
    return { matchedCount: state.matchedCount };
  });
  return state;
}

const affectedSchedule = () => ({ entries: [
  { offering: 'offering', lectureSlot: 'lecture', tutorialSlot: 'tutorial' },
  { offering: 'other', lectureSlot: 'math' },
] });

test('Offering review: term details and publication (#23, #27)', async (t) => {
  await t.test('term and publication filters are applied and all slots show derived seats', async (t) => {
    const state = fixture(t);
    state.offering.slots[0].assignedCount = 4;
    state.others = [state.offering];
    const list = await listOfferings({ termId: 'term', publication: 'published' });
    assert.deepEqual(state.reads[0], { term: 'term', isPublished: true });
    assert.equal(list[0].slots.length, 2);
    assert.equal(list[0].slots[0].remainingCapacity, 26);
    assert.equal((await getOffering('offering')).instructors[0], 'Instructor');
  });
  await t.test('a complete valid draft can be published without clashing with itself', async (t) => {
    const state = fixture(t);
    assert.equal((await setPublication('offering', true)).isPublished, true);
    assert.equal(state.writes.length, 1);
  });
  await t.test('a draft missing its last required group cannot be republished', async (t) => {
    const state = fixture(t);
    state.offering.slots.pop();
    await assert.rejects(() => setPublication('offering', true), /needs at least one tutorial group/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('publication rechecks the curriculum session count and offering season', async (t) => {
    const state = fixture(t);
    state.offering.course.lectureHours = 4;
    await assert.rejects(() => setPublication('offering', true), /needs 2 weekly sessions/);
    state.offering.course.lectureHours = 2;
    state.offering.course.offeringSeasons = ['spring'];
    await assert.rejects(() => setPublication('offering', true), /not in the winter term/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('a copied draft with a room conflict cannot be published', async (t) => {
    const state = fixture(t);
    state.other.slots[0].sessions = [meeting(500, 560)];
    state.others = [state.other];
    await assert.rejects(() => setPublication('offering', true), /Room H1 is already booked/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('unpublishing refuses assigned students or schedule dependencies', async (t) => {
    const state = fixture(t);
    state.offering.isPublished = true;
    state.offering.slots[0].assignedCount = 1;
    await assert.rejects(() => setPublication('offering', false), /student is assigned/);
    state.offering.slots[0].assignedCount = 0;
    state.dependencies = true;
    await assert.rejects(() => setPublication('offering', false), /schedules or templates still use it/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('unpublishing also guards seats atomically after the initial read', async (t) => {
    const state = fixture(t);
    state.offering.isPublished = true;
    state.matchedCount = 0;
    await assert.rejects(() => setPublication('offering', false), /changed while/);
    assert.deepEqual(state.writes[0].filter.slots, { $not: { $elemMatch: { assignedCount: { $gt: 0 } } } });
    assert.equal(state.offering.isPublished, true);
  });
});

test('Offering review: safe group and metadata updates (#25)', async (t) => {
  await t.test('saves instructors and eligible groups using the existing curriculum', async (t) => {
    const state = fixture(t);
    await updateOffering('offering', { instructors: ['Another instructor'], eligibleGroups: [{ major: 'CS', semester: 1 }] });
    assert.deepEqual(state.writes[0].update.$set.instructors, ['Another instructor']);
    await assert.rejects(() => updateOffering('offering', { eligibleGroups: [{ major: 'DMET', semester: 8 }] }), /not part of the DMET/);
  });
  await t.test('an assigned student timetable clash is refused even in a different room', async (t) => {
    const state = fixture(t);
    state.schedules = [affectedSchedule()];
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 30, sessions: [meeting(630, 720)] }), /clash with MATH 103/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('another component of the same course is also checked', async (t) => {
    const state = fixture(t);
    state.schedules = [affectedSchedule()];
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 30, sessions: [meeting(750, 840)] }), /clash with CSEN 102 tutorial/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('a group edit cannot break a template before students are assigned', async (t) => {
    const state = fixture(t);
    state.templates = [affectedSchedule()];
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 30, sessions: [meeting(630, 720)] }), /existing schedule or template/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('adjacent sessions stay valid and the edited old slot is excluded', async (t) => {
    const state = fixture(t);
    state.schedules = [affectedSchedule()];
    await updateSlot('offering', 'lecture', { capacity: 35, sessions: [meeting(510, 600)] });
    assert.equal(state.writes.length, 1);
    assert.equal(state.writes[0].update.$set['slots.$.capacity'], 35);
  });
  await t.test('unrelated schedules do not prevent a valid update', async (t) => {
    const state = fixture(t);
    await updateSlot('offering', 'lecture', { capacity: 30, sessions: [meeting(630, 720)] });
    assert.equal(state.writes.length, 1);
  });
  await t.test('overlapping sessions in one group are invalid even in separate rooms', async (t) => {
    const state = fixture(t);
    state.offering.course.lectureHours = 4;
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 30,
      sessions: [meeting(480, 570), meeting(500, 590, 'H2')] }), /cannot overlap, even in different rooms/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('capacity cannot go below the current assigned count', async (t) => {
    const state = fixture(t);
    state.offering.slots[0].assignedCount = 10;
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 9, sessions: [meeting(480, 570)] }), /10 students already assigned/);
    assert.equal(state.writes.length, 0);
  });
  await t.test('a concurrent capacity/seat conflict does not report a successful update', async (t) => {
    const state = fixture(t);
    state.matchedCount = 0;
    await assert.rejects(() => updateSlot('offering', 'lecture', { capacity: 30, sessions: [meeting(480, 570)] }), /while you were editing/);
    assert.deepEqual(state.writes[0].filter.slots.$elemMatch.assignedCount, { $lte: 30 });
  });
});
