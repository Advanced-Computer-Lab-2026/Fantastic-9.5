import mongoose from 'mongoose';
import { advisingLifecycleFixture, ids, matches } from './advisingLifecycleFixture.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../../src/models/MandatoryCourseRemovalRequest.js';
import { Schedule } from '../../src/models/Schedule.js';
export { ids };

function query(read, populate = (value) => value) {
  let populated = false;
  const chain = { session: () => chain, select: () => chain, sort: () => chain,
    populate: () => { populated = true; return chain; },
    lean: async () => structuredClone(populated ? populate(read()) : read()),
    then: (resolve, reject) => Promise.resolve(read()).then(resolve, reject) };
  return chain;
}

export function mandatoryRemovalFixture(t) {
  const state = advisingLifecycleFixture(t);
  state.records = [{ student: ids.student, course: ids.course, status: 'failed', academicYear: '2025/2026', sitting: 'winter' }];
  state.courses = [state.offerings[0].course];
  t.mock.method(CourseRecord, 'find', (filter) => query(() => state.records.filter((item) => matches(item, filter)),
    (items) => items.map((item) => ({ ...item, course: state.courses.find((course) => course._id === item.course) ?? null }))));
  const populateRequests = (items) => items.map((item) => ({ ...item,
    course: state.courses.find((course) => course._id === String(item.course)) ?? item.course,
    conflictingCourse: state.courses.find((course) => course._id === String(item.conflictingCourse)) ?? null,
    requestedBy: { fullName: 'Test Advisor' }, decidedBy: item.decidedBy ? { fullName: 'Test Coordinator' } : null,
  }));
  t.mock.method(MandatoryCourseRemovalRequest, 'find', (filter) => query(() => state.removals.filter((item) => matches(item, filter)), populateRequests));
  t.mock.method(MandatoryCourseRemovalRequest, 'findOne', (filter) => query(() => state.removals.find((item) => matches(item, filter)) ?? null));
  t.mock.method(MandatoryCourseRemovalRequest, 'create', async (entries, options) => {
    if (!options.session.active) throw new Error('Request creation outside transaction');
    const created = [];
    for (const entry of entries) {
      await new MandatoryCourseRemovalRequest(entry).validate();
      const request = { ...structuredClone(entry), _id: (BigInt('0x' + ids.request) + BigInt(state.removals.length)).toString(16),
        decision: null, __v: 0, createdAt: new Date() };
      state.removals.push(request);
      created.push(request);
    }
    return created;
  });
  t.mock.method(MandatoryCourseRemovalRequest, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options.session.active) throw new Error('Request decision outside transaction');
    const current = state.removals.find((item) => matches(item, filter));
    if (!current || state.decisionConflict) return null;
    Object.assign(current, update.$set); current.__v += update.$inc.__v;
    await new MandatoryCourseRemovalRequest(current).validate();
    return structuredClone(current);
  });
  t.mock.method(Schedule, 'create', async (entries, options) => {
    if (!options.session.active) throw new Error('Schedule creation outside transaction');
    if (state.schedule) throw Object.assign(new Error('Duplicate schedule'), { code: 11000 });
    state.schedule = { ...entries[0], _id: ids.schedule, __v: 0, readyForReviewAt: null, processedAt: null };
    return [state.schedule];
  });
  t.mock.method(CourseOffering, 'updateOne', async (filter, update, options) => {
    if (!options.session.active) throw new Error('Seat release outside transaction');
    const slot = state.offerings.find((item) => item._id === String(filter._id))?.slots.find((item) => item._id === String(filter.slots.$elemMatch._id));
    if (!slot || slot.assignedCount < 1 || state.seatFailure) return { modifiedCount: 0 };
    slot.assignedCount += update.$inc['slots.$.assignedCount'];
    return { modifiedCount: 1 };
  });
  t.mock.method(CourseOffering, 'exists', (filter) => query(() => state.offerings.some((item) => item._id === String(filter._id)
    && item.slots.some((slot) => slot._id === String(filter['slots._id']))) ? { _id: filter._id } : null));
  let tail = Promise.resolve();
  t.mock.method(mongoose, 'startSession', async () => {
    const session = { active: false, endSession: async () => { state.endedSessions += 1; },
      withTransaction: async (action) => {
        const previous = tail; let release; tail = new Promise((resolve) => { release = resolve; }); await previous;
        const before = structuredClone({ schedule: state.schedule, removals: state.removals, offerings: state.offerings, writes: state.writes });
        session.active = true;
        try { return await action(); }
        catch (error) { Object.assign(state, before); throw error; }
        finally { session.active = false; release(); }
      },
    };
    return session;
  });
  return state;
}
