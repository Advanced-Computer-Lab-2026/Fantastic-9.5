import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { SwapRequest } from '../../src/models/SwapRequest.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { ids } from './templateFixture.js';

export const historyIds = {
  otherStudent: '600000000000000000000031',
  previousTerm: '100000000000000000000009',
};

function query(value) {
  const chain = { session: () => chain, select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => { const current = value(); return current ? structuredClone(current) : null; } };
  return chain;
}

// Read-only mocks for #38. The list query is scoped to the session user exactly
// like the real ownership filter, and the term is populated for the presentation.
// These tests never connect to or write the shared database.
export function swapHistoryFixture(t) {
  const state = {
    actor: { _id: ids.user, role: 'student' },
    profile: { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'normal', major: 'CS',
      currentSemester: 3, studyGroup: 4, enrollmentStatus: 'active' },
    terms: {
      [ids.term]: { _id: ids.term, academicYear: '2026/2027', season: 'winter', swapDeadline: '2099-01-01T00:00:00.000Z' },
      [historyIds.previousTerm]: { _id: historyIds.previousTerm, academicYear: '2025/2026', season: 'spring',
        swapDeadline: '2026-05-10T00:00:00.000Z' },
    },
    requests: [
      { _id: '800000000000000000000011', student: ids.user, term: ids.term, status: 'open',
        currentGroupNumber: 4, desiredGroupNumbers: [2, 5], statusChangedAt: null,
        createdAt: '2026-11-10T09:00:00.000Z' },
      { _id: '800000000000000000000012', student: ids.user, term: historyIds.previousTerm, status: 'completed',
        currentGroupNumber: 7, desiredGroupNumbers: [3], newGroupNumber: 3, completedWith: historyIds.otherStudent,
        statusChangedAt: '2026-05-04T11:00:00.000Z', createdAt: '2026-05-01T09:00:00.000Z' },
      { _id: '800000000000000000000013', student: ids.user, term: ids.term, status: 'withdrawn',
        currentGroupNumber: 4, desiredGroupNumbers: [6], statusChangedAt: '2026-11-02T12:00:00.000Z',
        createdAt: '2026-11-01T09:00:00.000Z' },
      { _id: '800000000000000000000014', student: ids.user, term: ids.term, status: 'expired',
        currentGroupNumber: 4, desiredGroupNumbers: [1], statusChangedAt: '2026-10-20T12:00:00.000Z',
        createdAt: '2026-10-01T09:00:00.000Z' },
      // Another student's request: never visible in my history.
      { _id: '800000000000000000000015', student: historyIds.otherStudent, term: ids.term, status: 'open',
        currentGroupNumber: 2, desiredGroupNumbers: [4], statusChangedAt: null,
        createdAt: '2026-11-12T09:00:00.000Z' },
    ],
  };

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  // #38 expiry: terms whose swap deadline passed, and the status-conditioned bulk update.
  t.mock.method(AcademicTerm, 'find', (filter) => query(() => Object.values(state.terms)
    .filter((term) => term.swapDeadline && new Date(term.swapDeadline) <= filter.swapDeadline.$lte)
    .map((term) => ({ _id: term._id }))));
  t.mock.method(SwapRequest, 'updateMany', async (filter, update) => {
    state.expiryFilter = filter;
    const termIds = filter.term.$in.map(String);
    const matched = state.requests.filter((request) => request.status === filter.status
      && termIds.includes(String(request.term)) && (!filter.student || String(request.student) === String(filter.student)));
    for (const request of matched) Object.assign(request, update.$set);
    return { modifiedCount: matched.length };
  });
  t.mock.method(SwapRequest, 'find', (filter) => {
    state.listFilter = filter;
    return query(() => state.requests
      .filter((request) => String(request.student) === String(filter.student))
      .map((request) => ({ ...request, term: state.terms[String(request.term)] ?? null }))
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt))));
  });
  return state;
}
