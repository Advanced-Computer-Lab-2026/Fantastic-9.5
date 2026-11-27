import { User } from '../../src/models/User.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { AdvisorProfile } from '../../src/models/AdvisorProfile.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Course } from '../../src/models/Course.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { ExitExamRequest } from '../../src/models/ExitExamRequest.js';
import { GraduationPlan } from '../../src/models/GraduationPlan.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';

export const ids = {
  student: '640000000000000000000001', normal: '640000000000000000000002',
  advisor: '640000000000000000000003', otherAdvisor: '640000000000000000000004',
  coordinator: '640000000000000000000005', removedAdvisor: '640000000000000000000006',
};

function query(value) {
  return { select() { return this; }, populate() { return this; }, sort() { return this; },
    lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
}

// code, type, credit hours, seasons, prerequisite codes, record status for the student
const CATALOGUE = [
  ['CSEN 101', 'core', 6, ['winter'], [], 'passed'],
  ['CSEN 201', 'core', 4, ['spring'], ['CSEN 101'], null],
  ['CSEN 202', 'core', 8, ['spring'], [], null],
  ['CSEN 301', 'core', 6, ['winter'], ['CSEN 201'], null],
  ['MATH 301', 'core', 8, ['winter', 'spring'], [], 'failed'],
  ['DE 404', 'huma', 4, ['spring'], [], 'current'],
  ['CSEN 401', 'core', 4, ['summer'], [], null],
  ['CSEN 911', 'elective', 4, ['winter', 'spring'], [], null],
  ['CSEN 912', 'elective', 4, ['winter', 'spring'], [], null],
  ['CSEN 913', 'elective', 4, ['spring'], [], null],
  ['CSEN 914', 'elective', 4, ['spring'], [], 'passed'],
  ['CSEN 915', 'elective', 4, ['winter'], [], 'current'],
];

export function graduationPlanFixture(t) {
  const users = [
    { _id: ids.student, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg', role: 'student', isActive: true },
    { _id: ids.normal, fullName: 'Ali Hamdy', email: 'ali.hamdy@student.guc.edu.eg', role: 'student', isActive: true },
    { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg', role: 'advisor', isActive: true },
    { _id: ids.otherAdvisor, fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg', role: 'advisor', isActive: true },
    { _id: ids.coordinator, fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg', role: 'coordinator', isActive: true },
    { _id: ids.removedAdvisor, fullName: 'Sherif Nabil', email: 'sherif.nabil@guc.edu.eg', role: 'advisor', isActive: true },
  ];
  const courses = CATALOGUE.map(([code, type, creditHours, offeringSeasons], index) => ({
    _id: `65000000000000000000${String(index).padStart(4, '0')}`, code, name: `${code} course`, type, creditHours,
    offeringSeasons, curriculum: [{ major: 'CS', semester: index + 1 }], prerequisites: [],
  }));
  const byCode = Object.fromEntries(courses.map((course) => [course.code, course]));
  CATALOGUE.forEach(([code, , , , prerequisites]) => {
    byCode[code].prerequisites = prerequisites.map((item) => ({ _id: byCode[item]._id, code: item }));
  });
  const records = CATALOGUE.filter((row) => row[5]).map(([code, , , , , status]) => ({
    course: byCode[code]._id, status, student: ids.student,
  }));
  const state = {
    users, courses, byCode, records,
    profiles: [
      { user: ids.student, studentId: '64-101', studentType: 'advising', major: 'CS', currentSemester: 4, academicStanding: 'good' },
      { user: ids.normal, studentId: '64-102', studentType: 'normal', major: 'CS', currentSemester: 3, academicStanding: 'good' },
    ],
    advisorProfiles: [{ user: ids.advisor, removedAt: null }, { user: ids.otherAdvisor, removedAt: null },
      { user: ids.removedAdvisor, removedAt: new Date('2026-01-01') }],
    term: { _id: '670000000000000000000001', academicYear: '2026/2027', season: 'winter' },
    upcomingTerms: [],
    offerings: [],
    exams: [],
    plans: [],
    created: [],
    updates: [],
    deleted: [],
  };

  t.mock.method(User, 'findById', (id) => query(state.users.find((user) => user._id === String(id)) ?? null));
  t.mock.method(AdvisorProfile, 'exists', async (filter) => state.advisorProfiles
    .some((profile) => profile.user === String(filter.user) && profile.removedAt === null) ? { _id: 'x' } : null);
  t.mock.method(StudentProfile, 'findOne', (filter) => {
    const profile = state.profiles.find((item) => item.user === String(filter.user));
    return query(profile ? { ...profile, user: state.users.find((user) => user._id === profile.user) } : null);
  });
  t.mock.method(StudentProfile, 'find', (filter) => {
    const ids = filter?.user?.$in ? filter.user.$in.map(String) : null;
    const profiles = state.profiles.filter((profile) => !ids || ids.includes(String(profile.user)));
    return query(profiles);
  });
  t.mock.method(CourseRecord, 'find', (filter) => query(state.records.filter((record) => record.student === String(filter.student))));
  t.mock.method(Course, 'find', (filter) => query(state.courses
    .filter((course) => course.curriculum.some((entry) => entry.major === filter['curriculum.major']))));
  const examMatches = (exam, filter) => exam.student === String(filter.student)
    && (!filter.course || String(exam.course) === String(filter.course))
    && (!('decision' in filter) || (filter.decision?.$in ? filter.decision.$in.includes(exam.decision) : exam.decision === filter.decision));
  // Approved extra-hours limits (none unless a test adds some).
  t.mock.method(ExtraHoursRequest, 'find', () => query(state.approvedExtraHours ?? []));
  t.mock.method(ExitExamRequest, 'find', (filter) => query(state.exams.filter((exam) => examMatches(exam, filter))));
  t.mock.method(ExitExamRequest, 'exists', async (filter) => (state.exams.some((exam) => examMatches(exam, filter)) ? { _id: 'x' } : null));
  t.mock.method(ExitExamRequest, 'create', async (doc) => {
    const exam = { _id: `69000000000000000000000${state.exams.length + 1}`, decision: null, decidedAt: null,
      createdAt: new Date(), updatedAt: new Date(), ...doc };
    state.exams.push(exam);
    return exam;
  });
  t.mock.method(AcademicTerm, 'findOne', () => query(state.term));
  t.mock.method(AcademicTerm, 'find', filter => query(state.upcomingTerms.filter(term =>
    filter.$or.some(candidate => candidate.academicYear === term.academicYear && candidate.season === term.season))));
  t.mock.method(CourseOffering, 'find', filter => query(state.offerings.filter(offering =>
    filter.term.$in.includes(offering.term) && filter.course.$in.includes(offering.course)
    && offering.isPublished === filter.isPublished)));
  // Supports the filters the service uses: student, createdBy, _id ({ $ne }), submittedAt (null or { $ne: null }).
  const matches = (plan, filter) => (!filter.student || plan.student === String(filter.student))
    && (!filter.createdBy || plan.createdBy === String(filter.createdBy))
    && (!filter._id?.$ne || plan._id !== String(filter._id.$ne))
    && (!('submittedAt' in filter) || (filter.submittedAt === null ? plan.submittedAt === null : plan.submittedAt !== null));
  const findPlans = (filter) => state.plans.filter((plan) => matches(plan, filter))
    .sort((left, right) => (right.submittedAt ?? 0) - (left.submittedAt ?? 0));
  t.mock.method(GraduationPlan, 'findOne', (filter) => query(findPlans(filter)[0] ?? null));
  t.mock.method(GraduationPlan, 'exists', async (filter) => (findPlans(filter).length ? { _id: 'x' } : null));
  t.mock.method(GraduationPlan, 'findById', (id) => query(state.plans.find((plan) => plan._id === String(id)) ?? null));
  // Mirrors the conditional write in updatePlan: owner, still a draft, same version.
  t.mock.method(GraduationPlan, 'findOneAndUpdate', (filter, update) => {
    state.beforeUpdate?.();
    const version = filter.__v ?? 0;
    const plan = state.plans.find((item) => item._id === String(filter._id) && item.createdBy === String(filter.createdBy)
      && item.submittedAt === null && (item.__v ?? 0) === version);
    if (!plan) return query(null);
    Object.assign(plan, update.$set, { __v: (plan.__v ?? 0) + update.$inc.__v, updatedAt: new Date() });
    state.updates.push(update.$set);
    return query({ ...plan });
  });
  // Mirrors the conditional delete in deletePlan.
  t.mock.method(GraduationPlan, 'deleteOne', async (filter) => {
    state.beforeUpdate?.();
    const index = state.plans.findIndex((item) => item._id === String(filter._id) && item.createdBy === String(filter.createdBy)
      && item.submittedAt === null && (item.__v ?? 0) === (filter.__v ?? 0));
    if (index === -1) return { deletedCount: 0 };
    state.deleted.push(...state.plans.splice(index, 1));
    return { deletedCount: 1 };
  });
  t.mock.method(GraduationPlan, 'create', async (doc) => {
    const plan = { _id: '680000000000000000000001', submittedAt: null, createdAt: new Date(), updatedAt: new Date(), ...doc };
    state.created.push(plan);
    return plan;
  });
  return state;
}

// A plan that satisfies every rule for the fixture student (spring/summer/winter after Winter 2026/2027).
export function validPlan(state, overrides = {}) {
  const id = (code) => state.byCode[code]._id;
  return {
    student: ids.student,
    terms: [
      { academicYear: '2026/2027', season: 'spring', courses: [id('CSEN 201'), id('MATH 301'), id('CSEN 911')] },
      { academicYear: '2026/2027', season: 'summer', courses: [id('CSEN 401')] },
      { academicYear: '2027/2028', season: 'winter', courses: [id('CSEN 301'), id('CSEN 912')] },
      { academicYear: '2027/2028', season: 'spring', courses: [id('CSEN 202')] },
    ],
    ...overrides,
  };
}

// Stores a saved plan built from validPlan, as if created earlier by `createdBy`.
export function addDraft(state, { createdBy = ids.advisor, submittedAt = null, version = 0 } = {}) {
  const plan = { _id: `68000000000000000000000${state.plans.length + 1}`, student: ids.student, createdBy, submittedAt,
    exitExamRequest: null, terms: validPlan(state).terms, __v: version, createdAt: new Date(), updatedAt: new Date() };
  state.plans.push(plan);
  return plan;
}
