import { ids, payload } from './templateFixture.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Schedule } from '../../src/models/Schedule.js';
import { ScheduleTemplate } from '../../src/models/ScheduleTemplate.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';

export const staffId = '800000000000000000000001';
const mathOffering = '200000000000000000000002';
const mathLecture = '400000000000000000000003';
const mathTutorial = '400000000000000000000004';
export const templateIds = { exact: '700000000000000000000002', superset: '700000000000000000000003',
  different: '700000000000000000000004', unpublished: '700000000000000000000005' };

function query(value) {
  const chain = { select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => structuredClone(value()) };
  return chain;
}

// Read-only mocks for #31–#34. These tests never connect to or write the shared database.
export function scheduleViewFixture(t) {
  const state = {
    actor: { _id: ids.user, role: 'student' },
    student: { _id: ids.user, fullName: 'Malak Ashraf', email: 'malak.ashraf@student.guc.edu.eg' },
    profile: { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'normal', major: 'CS',
      currentSemester: 1, studyGroup: 3, enrollmentStatus: 'active' },
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter' },
    schedule: { _id: ids.other, student: ids.user, term: ids.term, template: ids.template, entries: payload().entries,
      readyForReviewAt: null, processedAt: '2026-10-01T10:00:00Z', updatedAt: '2026-10-01T10:00:00Z' },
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
  state.offerings.push({
    _id: mathOffering, term: ids.term, isPublished: true, instructors: ['Dr. Rimon Elias', 'Dr. Amr Desouky'],
    course: { _id: ids.other, code: 'MATH 103', name: 'Maths', creditHours: 8, type: 'core',
      lectureHours: 4, tutorialHours: 4, labHours: 0 },
    slots: [
      { _id: mathLecture, type: 'lecture', groupNumber: 2, capacity: 20, assignedCount: 3,
        sessions: [{ day: 'sunday', startMinute: 510, endMinute: 600, room: 'H2' }, { day: 'tuesday', startMinute: 510, endMinute: 600, room: 'H2' }] },
      { _id: mathTutorial, type: 'tutorial', groupNumber: 4, capacity: 20, assignedCount: 3,
        sessions: [{ day: 'sunday', startMinute: 615, endMinute: 705, room: 'C3.104' }] },
    ],
  });
  const csen = payload().entries[0];
  const math = { offering: mathOffering, lectureSlot: mathLecture, tutorialSlot: mathTutorial };
  // #34 candidates: the student's own group (template), an exact match in another major,
  // a partial overlap, a superset and an unpublished exact match.
  state.templates = [
    { _id: ids.template, term: ids.term, major: 'CS', semester: 1, groupNumber: 3, isPublished: true, entries: [csen] },
    { _id: templateIds.exact, term: ids.term, major: 'DMET', semester: 1, groupNumber: 1, isPublished: true, entries: [csen] },
    { _id: templateIds.superset, term: ids.term, major: 'CS', semester: 1, groupNumber: 4, isPublished: true, entries: [csen, math] },
    { _id: templateIds.different, term: ids.term, major: 'CS', semester: 1, groupNumber: 5, isPublished: true, entries: [math] },
    { _id: templateIds.unpublished, term: ids.term, major: 'CS', semester: 1, groupNumber: 6, isPublished: false, entries: [csen] },
  ];
  state.asStaff = (role) => { state.actor = { _id: staffId, role }; };
  state.withMath = () => { state.schedule.entries.push(math); };
  state.asAdvisingStudent = (schedule) => {
    state.profile.studentType = 'advising'; state.profile.advisingReason = 'probation'; delete state.profile.studyGroup;
    state.schedule = { ...state.schedule, template: null, processedAt: null, readyForReviewAt: null, ...schedule };
  };

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(User, 'findOne', () => query(() => state.student));
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.term));
  t.mock.method(Schedule, 'findOne', () => query(() => state.schedule));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => {
    state.offeringQueries = (state.offeringQueries ?? 0) + 1;
    return state.offerings.filter((offering) => filter._id.$in.includes(String(offering._id)));
  }));
  t.mock.method(ScheduleTemplate, 'find', (filter) => query(() => {
    state.templateFilter = filter;
    return state.templates.filter((template) => String(template.term) === String(filter.term)
      && template.isPublished === filter.isPublished && String(template._id) !== String(filter._id.$ne));
  }));
  return state;
}
