import { MandatoryCourseRemovalRequest } from '../../src/models/MandatoryCourseRemovalRequest.js';
import { GraduationPlan } from '../../src/models/GraduationPlan.js';
import { ExitExamRequest } from '../../src/models/ExitExamRequest.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';
import { SlotChangeRequest } from '../../src/models/SlotChangeRequest.js';
import { ScheduleActivity } from '../../src/models/ScheduleActivity.js';
import { SwapRequest } from '../../src/models/SwapRequest.js';
import { User } from '../../src/models/User.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { Course } from '../../src/models/Course.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { Schedule } from '../../src/models/Schedule.js';
import { AdvisorAssignment } from '../../src/models/AdvisorAssignment.js';
import { AdvisorProfile } from '../../src/models/AdvisorProfile.js';

export const ids = {
  student: '640000000000000000000001', other: '640000000000000000000002',
  normal: '640000000000000000000003', advisor: '640000000000000000000004',
  coordinator: '640000000000000000000005', admin: '640000000000000000000006',
};

function query(value) {
  return { select() { return this; }, populate() { return this; }, sort() { return this; },
    lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
}

export function academicHistoryFixture(t) {
  const users = Object.entries(ids).map(([role, _id]) => ({
    _id, fullName: role === 'student' ? 'Omar Khaled' : `${role} user`,
    email: `${role}@${['student', 'other', 'normal'].includes(role) ? 'student.' : ''}guc.edu.eg`,
    role: ['student', 'other', 'normal'].includes(role) ? 'student' : role, isActive: true,
  }));
  const courses = ['Completed', 'Current', 'Failed', 'Unattended', 'Future', 'Other major', 'Elective'].map((name, index) => ({
    _id: `65000000000000000000000${index}`, code: `CSEN ${100 + index}`, name,
    creditHours: index + 2, type: index === 6 ? 'elective' : 'core',
    curriculum: [{ major: index === 5 ? 'DMET' : 'CS', semester: index + 1 }],
    offeringSeasons: index === 4 ? ['winter', 'summer'] : ['spring'], prerequisites: [],
  }));
  courses[4].prerequisites = [courses[0]];
  const profiles = ['student', 'other', 'normal'].map((key, index) => ({
    _id: `66000000000000000000000${index}`, user: ids[key], studentId: `64-${index + 100}`,
    studentType: key === 'normal' ? 'normal' : 'advising', faculty: 'MET', major: 'CS', gpa: 2.3,
    academicStanding: 'good', currentSemester: 5, enrollmentStatus: 'active',
    currentAdvisor: index === 0 ? ids.advisor : null,
  }));
  let nextRecord = 0;
  function record(courseIndex, year, sitting, status, grade, student = ids.student) {
    return { _id: String(++nextRecord).padStart(24, '0'), student, course: courses[courseIndex],
      academicYear: year, sitting, status, ...(grade === undefined ? {} : { grade }) };
  }
  const state = { users, profiles, courses, record, records: [
    record(0, '2024/2025', 'winter', 'failed', '5.0'),
    record(0, '2024/2025', 'makeup1', 'passed', '2.7'),
    record(0, '2025/2026', 'spring', 'passed', '1.7'),
    record(1, '2025/2026', 'winter', 'current'),
    record(2, '2025/2026', 'spring', 'failed', 'F'),
    record(3, '2025/2026', 'summer', 'unattended'),
    record(2, '2025/2026', 'makeup1', 'failed', '5.0'),
    record(3, '2025/2026', 'makeup2', 'failed', 'F'),
    record(4, '2025/2026', 'winter', 'passed', 'PRIVATE', ids.other),
  ] };
  const populated = (profile) => profile ? { ...profile,
    user: state.users.find((user) => user._id === profile.user && user.role === 'student'),
    currentAdvisor: state.users.find((user) => user._id === profile.currentAdvisor) ?? null,
  } : null;
  t.mock.method(User, 'findById', (id) => query(state.users.find((user) => user._id === String(id)) ?? null));
  t.mock.method(User, 'findOne', (filter) => query(state.users.find((user) => user._id === filter._id && user.role === filter.role) ?? null));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(populated(state.profiles.find((profile) => profile.user === String(filter.user)))));
  t.mock.method(StudentProfile, 'find', (filter = {}) => query(state.profiles
    .filter((profile) => !filter.studentType || profile.studentType === filter.studentType).map(populated)));
  t.mock.method(Course, 'find', (filter) => query(state.courses.filter((course) => course.curriculum.some((item) => item.major === filter['curriculum.major']))));
  t.mock.method(CourseRecord, 'find', (filter) => query(state.records.filter((item) => item.student === filter.student
    && (!filter.academicYear || item.academicYear === filter.academicYear))));
  t.mock.method(AcademicTerm, 'findOne', () => query(null));
  for (const model of [SwapRequest, ScheduleActivity, SlotChangeRequest, ExtraHoursRequest, ExitExamRequest, GraduationPlan, MandatoryCourseRemovalRequest]) {
    t.mock.method(model, 'find', () => query([]));
  }
  t.mock.method(Schedule, 'find', () => query([]));
  t.mock.method(Schedule, 'findOne', () => query(null));
  t.mock.method(AdvisorAssignment, 'find', () => query([]));
  // Advisors still in the advising system (offered in the directory's Advisor filter).
  t.mock.method(AdvisorProfile, 'find', () => query(users.filter((user) => user.role === 'advisor')
    .map((user) => ({ user, removedAt: null }))));
  return state;
}
