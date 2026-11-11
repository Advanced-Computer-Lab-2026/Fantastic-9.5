import mongoose from 'mongoose';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { AdvisorAssignment } from '../../src/models/AdvisorAssignment.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../../src/models/MandatoryCourseRemovalRequest.js';
import { Schedule } from '../../src/models/Schedule.js';
import { ScheduleActivity } from '../../src/models/ScheduleActivity.js';
import { SchedulingPreference } from '../../src/models/SchedulingPreference.js';
import { SlotChangeRequest } from '../../src/models/SlotChangeRequest.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { ids as templateIds } from './templateFixture.js';

export const ids = { ...templateIds, student: templateIds.user, advisor: '600000000000000000000002',
  schedule: '700000000000000000000002', request: '800000000000000000000001', lab: '400000000000000000000003' };

export function matches(document, filter) {
  return document && Object.entries(filter).every(([key, value]) => {
    const stored = document[key]?._id ?? document[key];
    if (key === 'eligibleGroups.major') return document.eligibleGroups.some((group) => group.major === value);
    if (key === 'eligibleGroups') return document.eligibleGroups.some((group) => group.major === value.$elemMatch.major
      && group.semester <= value.$elemMatch.semester.$lte);
    if (value?.$in) return value.$in.some((item) => String(item ?? '') === String(stored ?? ''));
    if (value?.$ne !== undefined) return String(stored ?? '') !== String(value.$ne ?? '');
    return String(stored ?? '') === String(value ?? '');
  });
}

function query(read) {
  const chain = { session: () => chain, select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => structuredClone(read()), then: (resolve, reject) => Promise.resolve(read()).then(resolve, reject) };
  return chain;
}

// Transaction-aware, isolated data. This fixture never opens a database connection.
export function advisingLifecycleFixture(t) {
  const state = {
    actor: { _id: ids.advisor, role: 'advisor', isActive: true }, assigned: true,
    student: { _id: ids.student, fullName: 'Test Student', email: 'student@student.guc.edu.eg' },
    profile: { user: ids.student, studentId: '64-12345', studentType: 'advising', major: 'CS',
      currentSemester: 5, academicStanding: 'good', gpa: 2, enrollmentStatus: 'active' },
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter',
      advisingDeadline: new Date(Date.now() + 86400000).toISOString() },
    schedule: { _id: ids.schedule, student: ids.student, term: ids.term, __v: 0,
      readyForReviewAt: null, processedAt: null, lastUpdatedBy: ids.advisor,
      entries: [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial, labSlot: ids.lab }] },
    offerings: [{ _id: ids.offering, term: ids.term, isPublished: true,
      eligibleGroups: [{ major: 'CS', semester: 5 }],
      course: { _id: ids.course, code: 'CSEN 501', name: 'Software Engineering', type: 'core', creditHours: 6,
        lectureHours: 2, tutorialHours: 2, labHours: 2, prerequisites: [], offeringSeasons: ['winter'],
        curriculum: [{ major: 'CS', semester: 5 }] },
      slots: ['lecture', 'tutorial', 'lab'].map((type, index) => ({ _id: ids[type], type,
        groupNumber: 1, assignedCount: 20, capacity: 20,
        sessions: [{ day: ['saturday', 'monday', 'wednesday'][index], startMinute: 600, endMinute: 690, room: 'C1' }] })) }],
    records: [], removals: [], extras: [], slotRequests: [], activities: [], writes: [],
    activityFailure: false, concurrent: false, endedSessions: 0,
  };
  t.mock.method(User, 'findById', () => query(() => state.actor));
  t.mock.method(User, 'findOne', () => query(() => state.student));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(() => matches(state.profile, filter) ? state.profile : null));
  t.mock.method(AdvisorAssignment, 'exists', () => query(() => state.assigned ? { _id: ids.advisor } : null));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.term));
  t.mock.method(Schedule, 'findOne', (filter) => query(() => matches(state.schedule, filter) ? state.schedule : null));
  t.mock.method(SchedulingPreference, 'findOne', () => query(() => null));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => state.offerings.filter((item) => matches(item, filter))));
  t.mock.method(CourseRecord, 'find', (filter) => query(() => state.records.filter((item) => matches(item, filter))));
  t.mock.method(ExtraHoursRequest, 'find', (filter) => query(() => state.extras.filter((item) => matches(item, filter))));
  t.mock.method(MandatoryCourseRemovalRequest, 'find', (filter) => query(() => state.removals.filter((item) => matches(item, filter))));
  t.mock.method(MandatoryCourseRemovalRequest, 'exists', (filter) => query(() => state.removals.find((item) => matches(item, filter)) ?? null));
  t.mock.method(SlotChangeRequest, 'exists', (filter) => query(() => state.slotRequests.find((item) => matches(item, filter)) ?? null));
  t.mock.method(ScheduleActivity, 'findOne', (filter) => query(() => state.activities.filter((item) => matches(item, filter))
    .sort((a, b) => b.scheduleVersion - a.scheduleVersion)[0] ?? null));
  t.mock.method(Schedule, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options?.session?.active) throw new Error('Schedule update must run inside its transaction');
    if (state.concurrent || !matches(state.schedule, filter)) return null;
    state.writes.push({ filter, update });
    Object.assign(state.schedule, update.$set, { __v: state.schedule.__v + update.$inc.__v });
    const result = structuredClone(state.schedule);
    return { ...result, toObject: () => result };
  });
  t.mock.method(ScheduleActivity, 'create', async (entries, options) => {
    if (!options?.session?.active) throw new Error('Activity must run inside the schedule transaction');
    if (state.activityFailure) throw new Error('Activity storage unavailable');
    for (const entry of entries) await new ScheduleActivity(entry).validate();
    state.activities.push(...structuredClone(entries));
    return entries;
  });
  let tail = Promise.resolve();
  t.mock.method(mongoose, 'startSession', async () => {
    const session = { active: false,
      endSession: async () => { state.endedSessions += 1; },
      withTransaction: async (callback) => {
        const previous = tail; let release;
        tail = new Promise((resolve) => { release = resolve; });
        await previous;
        const before = structuredClone({ schedule: state.schedule, activities: state.activities, writes: state.writes });
        session.active = true;
        try { return await callback(); }
        catch (error) { Object.assign(state, before); throw error; }
        finally { session.active = false; release(); }
      },
    };
    return session;
  });
  return state;
}
