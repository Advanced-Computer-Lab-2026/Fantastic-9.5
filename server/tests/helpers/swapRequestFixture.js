import mongoose from 'mongoose';
import { ids, payload } from './templateFixture.js';
import { templateIds } from './scheduleViewFixture.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Schedule } from '../../src/models/Schedule.js';
import { ScheduleTemplate } from '../../src/models/ScheduleTemplate.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { SwapRequest } from '../../src/models/SwapRequest.js';

function query(value) {
  const chain = { session: () => chain, select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => { const current = value(); return current ? structuredClone(current) : null; } };
  return chain;
}

// Read-only mocks plus a transaction-aware SwapRequest store for #35.
// These tests never connect to or write the shared database.
export function swapRequestFixture(t) {
  const state = {
    actor: { _id: ids.user, role: 'student' },
    student: { _id: ids.user, fullName: 'Malak Ashraf', email: 'malak.ashraf@student.guc.edu.eg', isActive: true },
    profile: { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'normal', major: 'CS',
      currentSemester: 1, studyGroup: 3, enrollmentStatus: 'active' },
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter',
      swapDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() },
    schedule: { _id: ids.other, student: ids.user, term: ids.term, template: ids.template, entries: payload().entries,
      readyForReviewAt: null, processedAt: '2026-10-01T10:00:00Z', updatedAt: '2026-10-01T10:00:00Z', __v: 0 },
    requests: [], request: null, transactions: 0, createFailure: null, withdrawSomeoneElseFirst: false,
    offerings: [{
      _id: ids.offering, term: ids.term, isPublished: true, instructors: ['Dr. Slim Abdennadher'],
      course: { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science', creditHours: 4,
        type: 'core', lectureHours: 2, tutorialHours: 2, labHours: 0 },
      slots: [
        { _id: ids.lecture, type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 20,
          sessions: [{ day: 'saturday', startMinute: 480, endMinute: 570, room: 'H1' }] },
        { _id: ids.tutorial, type: 'tutorial', groupNumber: 3, capacity: 20, assignedCount: 5,
          sessions: [{ day: 'monday', startMinute: 600, endMinute: 690, room: 'C7.201' }] },
      ],
    }],
  };
  // #34 candidates: the student's own group, an exact match in another major and a
  // second exact-match group number in the same major, for multi-group selection.
  state.templates = [
    { _id: ids.template, term: ids.term, major: 'CS', semester: 1, groupNumber: 3, isPublished: true, entries: payload().entries },
    { _id: templateIds.exact, term: ids.term, major: 'DMET', semester: 1, groupNumber: 1, isPublished: true, entries: payload().entries },
    { _id: templateIds.different, term: ids.term, major: 'CS', semester: 1, groupNumber: 8, isPublished: true, entries: payload().entries },
  ];

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(User, 'findOne', () => query(() => state.student));
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.term));
  t.mock.method(Schedule, 'findOne', () => query(() => state.schedule));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => state.offerings.filter((offering) => filter._id.$in.includes(String(offering._id)))));
  t.mock.method(ScheduleTemplate, 'find', (filter) => query(() => {
    state.templateFilter = filter;
    return state.templates.filter((template) => String(template.term) === String(filter.term)
      && template.isPublished === filter.isPublished && String(template._id) !== String(filter._id.$ne));
  }));
  t.mock.method(SwapRequest, 'findOne', (filter) => query(() => state.request
    && (filter.student === undefined || String(state.request.student) === String(filter.student))
    && (filter.status === undefined || state.request.status === filter.status) ? state.request : null));
  // #39 conditional withdraw write; only an open request can ever flip.
  t.mock.method(SwapRequest, 'updateOne', async (filter, update, options) => {
    if (!options?.session) throw new Error('Request write outside transaction');
    if (state.withdrawSomeoneElseFirst) return { modifiedCount: 0 };
    if (!state.request || String(state.request._id) !== String(filter._id)
      || String(state.request.student) !== String(filter.student)
      || state.request.status !== filter.status) return { modifiedCount: 0 };
    Object.assign(state.request, update.$set);
    state.request.__v = (state.request.__v ?? 0) + (update.$inc?.__v ?? 0);
    return { modifiedCount: 1 };
  });
  t.mock.method(SwapRequest, 'create', async ([input], options) => {
    if (!options?.session) throw new Error('Swap request write outside transaction');
    if (state.createFailure) throw state.createFailure;
    const document = new SwapRequest({ _id: ids.other, ...input });
    await document.validate();
    const persisted = JSON.parse(JSON.stringify(document));
    state.requests.push(persisted); return [persisted];
  });
  // Serialize simulated transactions and restore the request store on failure.
  let tail = Promise.resolve();
  t.mock.method(mongoose.connection, 'transaction', async (callback) => {
    const before = tail; let release; tail = new Promise((resolve) => { release = resolve; }); await before;
    state.transactions += 1;
    const saved = structuredClone({ requests: state.requests, request: state.request });
    try { return await callback({ testTransaction: true }); }
    catch (error) { state.requests = saved.requests; state.request = saved.request; throw error; }
    finally { release(); }
  });
  return state;
}
