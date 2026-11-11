import mongoose from 'mongoose';
import { ids, payload } from './templateFixture.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Schedule } from '../../src/models/Schedule.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { SwapRequest } from '../../src/models/SwapRequest.js';

export const completionIds = {
  requesterUser: '600000000000000000000021',
  requesterProfile: '600000000000000000000022',
  requesterSchedule: '500000000000000000000003',
  requesterTemplate: '500000000000000000000009',
  request: '800000000000000000000003',
  altLecture: '400000000000000000000007',
  altTutorial: '400000000000000000000008',
  mathOffering: '200000000000000000000003',
  mathLecture: '400000000000000000000005',
  mathTutorial: '400000000000000000000006',
};

const csenEntry = () => payload().entries[0];
export const alternateCsenEntry = () => ({ ...csenEntry(), lectureSlot: completionIds.altLecture,
  tutorialSlot: completionIds.altTutorial });
export const mathEntry = () => ({ offering: completionIds.mathOffering,
  lectureSlot: completionIds.mathLecture, tutorialSlot: completionIds.mathTutorial });

function query(value) {
  const chain = { session: () => chain, select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => { const current = value(); return current ? structuredClone(current) : null; } };
  return chain;
}

// Transaction-aware mocks for #37 swap completion. Reads clone, writes mutate the
// state objects and the transaction wrapper restores a deep snapshot on failure.
// These tests never connect to or write the shared database.
export function swapCompletionFixture(t) {
  const state = {
    actor: { _id: ids.user, role: 'student' },
    profile: { _id: '600000000000000000000019', user: ids.user, studentId: '64-12345', studentType: 'normal',
      major: 'CS', currentSemester: 1, studyGroup: 2, enrollmentStatus: 'active', __v: 5 },
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter',
      swapDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() },
    // Viewer holds slot A (a full lecture!) + B; requester holds C + D.
    schedule: { _id: '500000000000000000000002', student: ids.user, term: ids.term, template: ids.template,
      entries: [csenEntry()], processedAt: '2026-10-01T10:00:00Z', __v: 3 },
    schedules: [],
    profiles: [],
    request: { _id: completionIds.request, student: completionIds.requesterUser, term: ids.term,
      status: 'open', currentGroupNumber: 1, desiredGroupNumbers: [2, 5], __v: 0 },
    offerings: [
      { _id: ids.offering, term: ids.term, isPublished: true, instructors: [],
        course: { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science', creditHours: 4,
          type: 'core', lectureHours: 2, tutorialHours: 2, labHours: 0 },
        slots: [
          { _id: ids.lecture, type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 20,
            sessions: [{ day: 'saturday', startMinute: 480, endMinute: 570, room: 'H1' }] },
          { _id: ids.tutorial, type: 'tutorial', groupNumber: 3, capacity: 20, assignedCount: 12,
            sessions: [{ day: 'monday', startMinute: 600, endMinute: 690, room: 'C7.201' }] },
          { _id: completionIds.altLecture, type: 'lecture', groupNumber: 2, capacity: 20, assignedCount: 3,
            sessions: [{ day: 'tuesday', startMinute: 480, endMinute: 570, room: 'H3' }] },
          { _id: completionIds.altTutorial, type: 'tutorial', groupNumber: 4, capacity: 20, assignedCount: 2,
            sessions: [{ day: 'tuesday', startMinute: 600, endMinute: 690, room: 'C8.104' }] },
        ] },
      { _id: completionIds.mathOffering, term: ids.term, isPublished: true, instructors: [],
        course: { _id: '300000000000000000000002', code: 'MATH 103', name: 'Maths', creditHours: 8,
          type: 'core', lectureHours: 4, tutorialHours: 4, labHours: 0 },
        slots: [
          { _id: completionIds.mathLecture, type: 'lecture', groupNumber: 2, capacity: 20, assignedCount: 1,
            sessions: [{ day: 'sunday', startMinute: 510, endMinute: 600, room: 'H2' }] },
          { _id: completionIds.mathTutorial, type: 'tutorial', groupNumber: 4, capacity: 20, assignedCount: 1,
            sessions: [{ day: 'sunday', startMinute: 615, endMinute: 705, room: 'C3.104' }] },
        ] },
    ],
    transactions: 0, claimFailure: null, completeSomeoneElseFirst: false,
  };
  state.schedules.push({
    _id: completionIds.requesterSchedule, student: completionIds.requesterUser, term: ids.term,
    template: completionIds.requesterTemplate, entries: [alternateCsenEntry()],
    processedAt: '2026-10-02T10:00:00Z', __v: 1,
  });
  state.profiles.push({ _id: completionIds.requesterProfile, user: completionIds.requesterUser,
    studentId: '64-54321', studentType: 'normal', major: 'CS', currentSemester: 1, studyGroup: 1,
    enrollmentStatus: 'active', __v: 2 });

  const slotFor = (offeringId, slotId) => state.offerings.find((item) => String(item._id) === String(offeringId))
    ?.slots?.find((item) => String(item._id) === String(slotId));
  const snapshot = () => structuredClone({
    profiles: [state.profile, ...state.profiles],
    schedules: [state.schedule, ...state.schedules],
    request: state.request,
    offerings: state.offerings.map((item) => ({ _id: item._id,
      slots: item.slots.map((slot) => ({ _id: slot._id, assignedCount: slot.assignedCount })) })),
  });

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.term));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(() => filter.user
    ? [state.profile, ...state.profiles].find((item) => String(item.user) === String(filter.user))
    : state.profile));
  t.mock.method(Schedule, 'findOne', (filter) => query(() =>
    [state.schedule, ...state.schedules].find((item) => filter.term === undefined
      || String(item.term) === String(filter.term)) && [state.schedule, ...state.schedules]
      .find((item) => String(item.student) === String(filter.student))));
  t.mock.method(SwapRequest, 'findOne', (filter) => {
    return query(() => state.request
      && (filter._id === undefined || String(state.request._id) === String(filter._id))
      && (filter.term === undefined || String(state.request.term) === String(filter.term))
      ? state.request : null);
  });
  t.mock.method(CourseOffering, 'find', (filter) => query(() => state.offerings.filter((offering) =>
    filter._id.$in.map(String).includes(String(offering._id)))));
  t.mock.method(CourseOffering, 'updateOne', async (filter, update, options) => {
    if (!options?.session) throw new Error('Seat write outside transaction');
    if (state.claimFailure && update.$inc && update.$inc['slots.$.assignedCount'] === 1) return { modifiedCount: 0 };
    const condition = filter.slots?.$elemMatch;
    const slot = slotFor(filter._id, condition._id);
    if (condition.assignedCount?.$gte !== undefined && (slot?.assignedCount ?? 0) < condition.assignedCount.$gte) {
      return { modifiedCount: 0 };
    }
    if (update.$inc && update.$inc['slots.$.assignedCount'] === 1) {
      if (!filter.isPublished || (slot?.assignedCount ?? 0) >= condition.capacity
        || condition.capacity === undefined) return { modifiedCount: 0 };
    }
    if (!slot) return { modifiedCount: 0 };
    slot.assignedCount += update.$inc['slots.$.assignedCount'];
    return { modifiedCount: 1 };
  });
  t.mock.method(Schedule, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options?.session) throw new Error('Schedule write outside transaction');
    const current = [state.schedule, ...state.schedules].find((item) => String(item._id) === String(filter._id));
    if (!current || (current.__v ?? 0) !== (filter.__v ?? 0)) return null;
    const replaced = { entries: update.$set.entries, template: update.$set.template,
      lastUpdatedBy: update.$set.lastUpdatedBy, __v: (current.__v ?? 0) + 1 };
    Object.assign(current, replaced);
    return structuredClone(current);
  });
  t.mock.method(StudentProfile, 'updateOne', async (filter, update, options) => {
    if (!options?.session) throw new Error('Profile write outside transaction');
    const current = [state.profile, ...state.profiles].find((item) => String(item._id) === String(filter._id));
    if (!current) return { modifiedCount: 0 };
    Object.assign(current, update.$set ?? {});
    current.__v = (current.__v ?? 0) + (update.$inc?.__v ?? 0);
    return { modifiedCount: 1 };
  });
  t.mock.method(SwapRequest, 'updateOne', async (filter, update, options) => {
    if (!options?.session) throw new Error('Request write outside transaction');
    if (state.completeSomeoneElseFirst) return { modifiedCount: 0 };
    if (!state.request || String(state.request._id) !== String(filter._id)
      || state.request.status !== filter.status) return { modifiedCount: 0 };
    Object.assign(state.request, update.$set);
    state.request.__v = (state.request.__v ?? 0) + (update.$inc?.__v ?? 0);
    return { modifiedCount: 1 };
  });
  // Serialize simulated transactions and restore the snapshot on failure so a
  // thrown conflict leaves no partial exchange behind.
  let tail = Promise.resolve();
  t.mock.method(mongoose.connection, 'transaction', async (callback) => {
    const before = tail; let release; tail = new Promise((resolve) => { release = resolve; }); await before;
    state.transactions += 1;
    const saved = snapshot();
    try { return await callback({ testTransaction: true }); }
    catch (error) {
      const restored = structuredClone(saved);
      state.profiles = restored.profiles.slice(1);
      [state.profile] = restored.profiles;
      state.schedules = restored.schedules.slice(1);
      [state.schedule] = restored.schedules;
      state.request = restored.request;
      for (const offering of state.offerings) {
        const savedOffering = restored.offerings.find((item) => String(item._id) === String(offering._id));
        for (const slot of offering.slots) {
          slot.assignedCount = savedOffering?.slots?.find((item) => String(item._id) === String(slot._id))?.assignedCount
            ?? slot.assignedCount;
        }
      }
      throw error;
    }
    finally { release(); }
  });
  return state;
}
