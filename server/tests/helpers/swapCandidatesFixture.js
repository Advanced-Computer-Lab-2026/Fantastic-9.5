import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Schedule } from '../../src/models/Schedule.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { SwapRequest } from '../../src/models/SwapRequest.js';
import { ids, payload } from './templateFixture.js';

export const candidateIds = {
  requester: '600000000000000000000007',
  requesterTwo: '600000000000000000000008',
  mathOffering: '200000000000000000000003',
  mathLecture: '400000000000000000000005',
  mathTutorial: '400000000000000000000006',
  dupeOffering: '200000000000000000000009',
};

const csenEntry = () => payload().entries[0];
export const mathEntry = () => ({ offering: candidateIds.mathOffering,
  lectureSlot: candidateIds.mathLecture, tutorialSlot: candidateIds.mathTutorial });
export const duplicateCsenEntry = () => ({ ...csenEntry(), offering: candidateIds.dupeOffering,
  lectureSlot: '400000000000000000000007', tutorialSlot: '400000000000000000000008' });

function query(valueFn) {
  const chain = { select: () => chain, sort: () => chain, populate: () => chain, session: () => chain,
    lean: async () => { const value = valueFn(); return value ? structuredClone(value) : null; } };
  return chain;
}

const csenCourse = { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science', creditHours: 4,
  type: 'core', lectureHours: 2, tutorialHours: 2, labHours: 0 };
const mathCourse = { _id: '300000000000000000000002', code: 'MATH 103', name: 'Maths', creditHours: 8,
  type: 'core', lectureHours: 4, tutorialHours: 4, labHours: 0 };

// Read-only mocks for #36 listing. Tests mutate `state` fields to craft scenarios.
// These tests never connect to or write the shared database.
export function swapCandidatesFixture(t) {
  const state = {
    actor: { _id: ids.user, role: 'student' },
    profile: { _id: ids.other, user: ids.user, studentType: 'normal', major: 'CS',
      currentSemester: 3, studyGroup: 2, enrollmentStatus: 'active' },
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter' },
    // Viewer: CSEN 102 (processed), owns group 2.
    schedule: { _id: '500000000000000000000002', student: ids.user, term: ids.term, template: null,
      entries: [csenEntry()], processedAt: '2026-10-01T10:00:00Z' },
    profiles: [{ _id: '500000000000000000000003', user: candidateIds.requester, studyGroup: 1 },
      { _id: '500000000000000000000004', user: candidateIds.requesterTwo, studyGroup: 3 }],
    requests: [
      // The exact match from a requester who desires the viewer's group.
      { _id: '800000000000000000000001', student: candidateIds.requester, term: ids.term, status: 'open',
        currentGroupNumber: 1, desiredGroupNumbers: [2, 5] },
      // A different desired group at the same term (excluded by rule 3).
      { _id: '800000000000000000000002', student: candidateIds.requesterTwo, term: ids.term, status: 'open',
        currentGroupNumber: 3, desiredGroupNumbers: [1, 3] },
      // The viewer's own request (excluded by rule 7).
      { _id: '800000000000000000000003', student: ids.user, term: ids.term, status: 'open',
        currentGroupNumber: 2, desiredGroupNumbers: [2, 5] },
      // Closed request (excluded by rule 2).
      { _id: '800000000000000000000004', student: candidateIds.requesterTwo, term: ids.term, status: 'completed',
        currentGroupNumber: 3, desiredGroupNumbers: [2] },
      // Open request in another term (excluded by rule 5).
      { _id: '800000000000000000000005', student: candidateIds.requester, term: '100000000000000000000009',
        status: 'open', currentGroupNumber: 1, desiredGroupNumbers: [2] },
    ],
    schedules: [
      { _id: '500000000000000000000005', student: candidateIds.requester, term: ids.term, template: null,
        entries: [csenEntry()], processedAt: '2026-10-02T10:00:00Z' },
      { _id: '500000000000000000000006', student: candidateIds.requesterTwo, term: ids.term, template: null,
        entries: [csenEntry()], processedAt: '2026-10-02T10:00:00Z' },
    ],
    offerings: [
      { _id: ids.offering, term: ids.term, isPublished: true, instructors: [], course: csenCourse,
        slots: [
          { _id: ids.lecture, type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 1,
            sessions: [{ day: 'saturday', startMinute: 480, endMinute: 570, room: 'H1' }] },
          { _id: ids.tutorial, type: 'tutorial', groupNumber: 3, capacity: 20, assignedCount: 1,
            sessions: [{ day: 'monday', startMinute: 600, endMinute: 690, room: 'C7.201' }] },
        ] },
      { _id: candidateIds.dupeOffering, term: ids.term, isPublished: true, instructors: [], course: csenCourse,
        slots: [
          { _id: '400000000000000000000007', type: 'lecture', groupNumber: 2, capacity: 20, assignedCount: 0,
            sessions: [{ day: 'tuesday', startMinute: 480, endMinute: 570, room: 'H3' }] },
          { _id: '400000000000000000000008', type: 'tutorial', groupNumber: 5, capacity: 20, assignedCount: 0,
            sessions: [{ day: 'tuesday', startMinute: 600, endMinute: 690, room: 'C8.104' }] },
        ] },
      { _id: candidateIds.mathOffering, term: ids.term, isPublished: true, instructors: [], course: mathCourse,
        slots: [
          { _id: candidateIds.mathLecture, type: 'lecture', groupNumber: 2, capacity: 20, assignedCount: 0,
            sessions: [{ day: 'sunday', startMinute: 510, endMinute: 600, room: 'H2' }] },
          { _id: candidateIds.mathTutorial, type: 'tutorial', groupNumber: 4, capacity: 20, assignedCount: 0,
            sessions: [{ day: 'sunday', startMinute: 615, endMinute: 705, room: 'C3.104' }] },
        ] },
    ],
  };

  state.scheduleFor = (user) => state.schedules.find((item) => String(item.student) === String(user));
  state.requestFor = (id) => state.requests.find((item) => String(item._id) === String(id));

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.term));
  t.mock.method(Schedule, 'findOne', () => query(() => state.schedule));
  t.mock.method(SwapRequest, 'find', (filter) => query(() => state.requests.filter((request) =>
    String(request.term) === String(filter.term) && request.status === filter.status
    && String(request.student) !== String(filter.student.$ne)
    && request.desiredGroupNumbers.includes(filter.desiredGroupNumbers))));
  t.mock.method(StudentProfile, 'find', (filter) => query(() => state.profiles.filter((item) =>
    filter.user.$in.map(String).includes(String(item.user)))));
  t.mock.method(Schedule, 'find', (filter) => query(() => state.schedules.filter((item) =>
    filter.student.$in.map(String).includes(String(item.student)) && String(item.term) === String(filter.term))));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => state.offerings.filter((offering) =>
    filter._id.$in.map(String).includes(String(offering._id)))));
  return state;
}
