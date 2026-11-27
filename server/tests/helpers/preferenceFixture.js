import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { SchedulingPreference } from '../../src/models/SchedulingPreference.js';
import { ids } from './templateFixture.js';

function query(read) {
  const chain = { sort: () => chain, select: () => chain, populate: () => chain,
    lean: async () => structuredClone(read()), then: (resolve, reject) => Promise.resolve(read()).then(resolve, reject) };
  return chain;
}

export function preferenceFixture(t) {
  const state = { role: 'student', active: true, preference: null, writes: [], queries: [],
    profile: { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'advising', major: 'CS', currentSemester: 3,
      faculty: 'MET', academicStanding: 'probation', advisingReason: 'probation' },
    terms: [{ _id: ids.term, academicYear: '2026/2027', season: 'winter', termStartDate: new Date(Date.now() - 86_400_000),
      termEndDate: new Date(Date.now() + 2 * 86_400_000), advisingDeadline: new Date(Date.now() + 86_400_000) }],
    offerings: [{ _id: ids.offering, term: ids.term, isPublished: true, eligibleGroups: [{ major: 'CS', semester: 1 }],
      course: { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science' },
      slots: [{ groupNumber: 1, capacity: 20, assignedCount: 20 }, { groupNumber: 2, capacity: 20, assignedCount: 0 }] }],
  };
  t.mock.method(User, 'findById', () => query(() => ({ _id: ids.user, role: state.role, isActive: state.active,
    fullName: 'Omar Khaled', email: 'omar@student.guc.edu.eg' })));
  t.mock.method(User, 'findOne', () => query(() => ({ _id: ids.user, role: state.role, isActive: state.active,
    fullName: 'Omar Khaled', email: 'omar@student.guc.edu.eg', passwordHash: state.passwordHash })));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(() => {
    state.profileQuery = filter; return state.profile;
  }));
  t.mock.method(AcademicTerm, 'findOne', (filter) => query(() => state.terms
    .filter((term) => term.termStartDate <= filter.termStartDate.$lte && term.termEndDate >= filter.termEndDate.$gte)
    .sort((left, right) => right.termStartDate - left.termStartDate)[0] ?? null));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => {
    state.queries.push(filter); state.afterOfferingsRead?.();
    return state.offerings.filter((item) => String(item.term) === String(filter.term) && item.isPublished
      && item.eligibleGroups.some((group) => group.major === filter['eligibleGroups.major']));
  }));
  t.mock.method(SchedulingPreference, 'findOne', (filter) => query(() => {
    state.readQuery = filter;
    return state.preference && String(state.preference.student) === String(filter.student)
      && String(state.preference.term) === String(filter.term) ? state.preference : null;
  }));
  t.mock.method(SchedulingPreference, 'create', async (input) => {
    if (state.preference || state.duplicate) throw Object.assign(new Error('Duplicate'), { code: 11000 });
    const doc = new SchedulingPreference({ _id: ids.other, ...input, __v: 0, createdAt: new Date(), updatedAt: new Date() });
    await doc.validate(); state.writes.push(input); state.preference = JSON.parse(JSON.stringify(doc)); return doc;
  });
  t.mock.method(SchedulingPreference, 'findOneAndUpdate', async (filter, update, options) => {
    state.updateQuery = filter; state.updateOptions = options;
    const version = filter.__v ?? 0;
    if (state.stale || !state.preference || state.preference.student !== filter.student || state.preference.term !== filter.term
      || (state.preference.__v ?? 0) !== version) return null;
    const doc = new SchedulingPreference({ ...state.preference, ...update.$set, __v: version + 1, updatedAt: new Date() });
    await doc.validate(); state.writes.push(update); state.preference = JSON.parse(JSON.stringify(doc)); return doc;
  });
  return state;
}
