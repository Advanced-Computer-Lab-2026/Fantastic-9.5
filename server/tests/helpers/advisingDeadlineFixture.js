import assert from 'node:assert/strict';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { AdvisorProfile } from '../../src/models/AdvisorProfile.js';
import { Notification } from '../../src/models/Notification.js';
import { Schedule } from '../../src/models/Schedule.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';

export const ids = { term: '100000000000000000000001', advisor: '600000000000000000000001',
  otherAdvisor: '600000000000000000000002', coordinator: '600000000000000000000003' };
export const NOW = new Date('2026-11-11T10:00:00Z').getTime();
const query = (read) => {
  const chain = { select: () => chain, populate: () => chain, lean: async () => structuredClone(await read()) };
  return chain;
};

export function advisingDeadlineFixture(t, { timers = false } = {}) {
  t.mock.timers.enable({ apis: timers ? ['Date', 'setInterval'] : ['Date'], now: NOW });
  const state = { termReads: 0, notifications: [], initialized: false, failedRecipients: new Set(), logs: [],
    terms: [{ _id: ids.term, academicYear: '2026/2027', season: 'winter', advisingDeadline: new Date(NOW + 72 * 3600000) }],
    coordinators: [{ _id: ids.coordinator, role: 'coordinator', isActive: true }],
    memberships: [ids.advisor, ids.otherAdvisor].map((user) => ({ user, removedAt: null })),
    schedules: [], profiles: [],
  };
  state.addStudent = (index, advisor = ids.advisor) => {
    const userId = (0x700000000000000000000000n + BigInt(index)).toString(16);
    state.schedules.push({ _id: (0x800000000000000000000000n + BigInt(index)).toString(16), student: userId,
      term: ids.term, processedAt: null, readyForReviewAt: index % 2 ? null : new Date(NOW - 3600000) });
    state.profiles.push({ user: { _id: userId, fullName: `Student ${index}`, role: 'student', isActive: true },
      studentId: `64-${10000 + index}`, studentType: 'advising', enrollmentStatus: 'active',
      currentAdvisor: advisor ? { _id: advisor, role: 'advisor', isActive: true } : null });
  };
  state.addStudent(1); state.addStudent(2, ids.otherAdvisor);
  t.mock.method(AcademicTerm, 'find', (filter) => query(() => {
    state.termReads += 1;
    if (state.termFailure) throw new Error('Terms unavailable');
    return state.terms.filter((term) => term.advisingDeadline > filter.advisingDeadline.$gt && term.advisingDeadline <= filter.advisingDeadline.$lte);
  }));
  t.mock.method(Schedule, 'find', (filter) => query(() => state.schedules.filter((schedule) =>
    String(schedule.term) === String(filter.term) && (schedule.processedAt ?? null) === filter.processedAt)));
  t.mock.method(StudentProfile, 'find', (filter) => query(() => state.profiles
    .filter((profile) => filter.user.$in.map(String).includes(profile.user?._id) && profile.studentType === filter.studentType && profile.enrollmentStatus === filter.enrollmentStatus)
    .map((profile) => ({ ...profile,
      user: profile.user?.isActive && profile.user.role === 'student' ? profile.user : null,
      currentAdvisor: profile.currentAdvisor?.isActive && profile.currentAdvisor.role === 'advisor' ? profile.currentAdvisor : null,
    }))));
  t.mock.method(User, 'find', (filter) => query(() => state.coordinators.filter((user) => user.role === filter.role && user.isActive === filter.isActive)));
  t.mock.method(AdvisorProfile, 'find', (filter) => query(() => state.memberships.filter((membership) => membership.removedAt === filter.removedAt)));
  t.mock.method(Notification, 'init', async () => { state.initialized = true; });
  t.mock.method(Notification, 'updateOne', async (filter, update, options) => {
    assert.equal(state.initialized, true, 'initialize the unique index before delivery');
    assert.deepEqual(options, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
    assert.deepEqual(Object.keys(update), ['$setOnInsert'], 'reruns must never overwrite/read-reset an existing notice');
    if (state.failedRecipients.has(filter.recipient)) throw new Error('Notification storage unavailable');
    if (state.notifications.some((notice) => notice.recipient === filter.recipient && notice.dedupeKey === filter.dedupeKey)) return { upsertedCount: 0 };
    const notice = { ...structuredClone(update.$setOnInsert), readAt: null, createdAt: new Date(),
      _id: (0x900000000000000000000000n + BigInt(state.notifications.length)).toString(16) };
    state.notifications.push(notice);
    await new Notification(notice).validate();
    if (state.duplicateRace) throw Object.assign(new Error('Concurrent insert'), { code: 11000 });
    return { upsertedCount: 1 };
  });
  t.mock.method(console, 'error', (...args) => { state.logs.push(args.join(' ')); });
  return state;
}
