import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../../src/models/User.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { AdvisorProfile } from '../../src/models/AdvisorProfile.js';
import { AdvisorAssignment } from '../../src/models/AdvisorAssignment.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { Schedule } from '../../src/models/Schedule.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { SchedulingPreference } from '../../src/models/SchedulingPreference.js';
import { Wallet } from '../../src/models/Wallet.js';
import { emailFixture } from './emailFixture.js';

export const ids = { coordinator: '100000000000000000000001', student: '100000000000000000000002',
  advisor: '200000000000000000000001', nextAdvisor: '200000000000000000000002', profile: '300000000000000000000001',
  assignment: '400000000000000000000001', previous: '400000000000000000000002' };

function matches(item, filter) {
  return item && Object.entries(filter).every(([key, value]) => value === null ? item[key] == null : String(item[key]) === String(value));
}

function query(read) {
  const populates = [];
  return { select() { return this; }, sort() { return this; }, session() { return this; },
    populate(options) { populates.push(options); return this; },
    lean: async () => structuredClone(await read(populates)),
    then: (resolve, reject) => Promise.resolve().then(() => read(populates)).then(resolve, reject) };
}

export function assignmentFixture(t) {
  const state = { actorRole: 'coordinator', actorActive: true, transactions: 0, writes: [],
    profileRace: false, membershipRace: false, historyFailure: false, profileFailure: false,
    emailDelivery: emailFixture(t),
    users: [
      { _id: ids.coordinator, role: 'coordinator', isActive: true, fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg' },
      { _id: ids.student, role: 'student', isActive: true, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
      { _id: ids.advisor, role: 'advisor', isActive: true, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg', passwordHash: 'private' },
      { _id: ids.nextAdvisor, role: 'advisor', isActive: true, fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg', passwordHash: 'private' },
    ],
    profile: { _id: ids.profile, user: ids.student, studentId: '64-12345', studentType: 'advising', faculty: 'MET',
      major: 'CS', currentSemester: 5, advisingReason: 'probation', academicStanding: 'probation', enrollmentStatus: 'active',
      currentAdvisor: ids.advisor, __v: 0 },
    memberships: [ids.advisor, ids.nextAdvisor].map((user, index) => ({ _id: `50000000000000000000000${index + 1}`,
      user, addedAt: new Date('2026-10-01T10:00:00Z'), removedAt: null, __v: 0 })),
    assignments: [
      { _id: ids.assignment, student: ids.student, advisor: ids.advisor, assignedBy: ids.coordinator,
        assignedAt: new Date('2026-10-02T10:00:00Z'), endedAt: null },
      { _id: ids.previous, student: ids.student, advisor: ids.nextAdvisor, assignedBy: ids.coordinator,
        assignedAt: new Date('2026-09-01T10:00:00Z'), endedAt: new Date('2026-10-02T10:00:00Z') },
    ],
    preserved: { schedule: { entries: ['existing courses'], readyForReviewAt: new Date(), processedAt: new Date() },
      requests: ['existing requests'], plans: ['existing plans'], courseRecords: ['existing grades'], wallet: { balance: 12345 } },
  };
  const user = (id) => state.users.find((item) => String(item._id) === String(id)) ?? null;
  const populatedProfile = (populates) => {
    if (!state.profile) return null;
    const profile = structuredClone(state.profile);
    for (const options of populates) {
      if (options.path === 'user') profile.user = user(profile.user);
      if (options.path === 'currentAdvisor') profile.currentAdvisor = user(profile.currentAdvisor);
    }
    return profile;
  };
  t.mock.method(User, 'findById', (id) => query(() => id === ids.coordinator
    ? { ...user(id), role: state.actorRole, isActive: state.actorActive } : user(id)));
  t.mock.method(User, 'findOne', (filter) => query(() => state.users.find((item) => matches(item, filter)) ?? null));
  t.mock.method(StudentProfile, 'findOne', (filter) => query((populates) =>
    matches(state.profile, filter) ? populatedProfile(populates) : null));
  t.mock.method(StudentProfile, 'find', () => query((populates) => state.profile ? [populatedProfile(populates)] : []));
  t.mock.method(AdvisorProfile, 'find', (filter) => query((populates) => state.memberships.filter((item) => matches(item, filter))
    .map((item) => {
      const options = populates.find((item) => item.path === 'user');
      const advisor = user(item.user);
      return options ? { ...item, user: matches(advisor, options.match ?? {}) ? advisor : null } : item;
    })));
  t.mock.method(AdvisorProfile, 'findOne', (filter) => query(() => state.memberships.find((item) => matches(item, filter)) ?? null));
  t.mock.method(AdvisorProfile, 'findOneAndUpdate', async (filter, update, options) => {
    if (update.$inc) assert.ok(options.session, 'Membership lock must be transactional');
    const profile = state.memberships.find((item) => matches(item, filter));
    if (!profile || state.membershipRace) return null;
    if (update.$inc) profile.__v += update.$inc.__v;
    if (update.$set) Object.assign(profile, update.$set);
    return structuredClone(profile);
  });
  t.mock.method(StudentProfile, 'updateOne', async (filter, update, options) => {
    assert.ok(options.session, 'Student assignment must be transactional');
    if (!matches(state.profile, filter) || state.profileRace) return { modifiedCount: 0 };
    if (state.profileFailure) throw new Error('Simulated profile failure');
    assert.deepEqual(Object.keys(update.$set), ['currentAdvisor']);
    Object.assign(state.profile, update.$set); state.profile.__v += update.$inc.__v;
    state.writes.push('profile'); return { modifiedCount: 1 };
  });
  t.mock.method(AdvisorAssignment, 'updateMany', async (filter, update, options) => {
    assert.ok(options.session, 'History must be transactional');
    assert.deepEqual(filter, { student: ids.student, endedAt: null });
    for (const assignment of state.assignments.filter((item) => matches(item, filter))) Object.assign(assignment, update.$set);
    state.writes.push('end history'); return { modifiedCount: 1 };
  });
  t.mock.method(AdvisorAssignment, 'create', async ([input], options) => {
    assert.ok(options.session, 'History must be transactional');
    if (state.historyFailure) throw new Error('Simulated history failure');
    const document = new AdvisorAssignment(input); await document.validate();
    const assignment = { _id: String(document._id), endedAt: null, ...structuredClone(input) };
    state.assignments.push(assignment); state.writes.push('new history'); return [assignment];
  });
  t.mock.method(AdvisorAssignment, 'find', () => query(() => state.assignments.map((item) => ({ ...item,
    advisor: user(item.advisor), assignedBy: user(item.assignedBy) })).sort((a, b) => b.assignedAt - a.assignedAt)));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => null));
  t.mock.method(Schedule, 'findOne', () => query(() => null));
  t.mock.method(CourseRecord, 'find', () => query(() => []));
  for (const model of [User, Schedule, CourseRecord, SchedulingPreference, Wallet]) {
    for (const method of ['create', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'bulkWrite']) {
      t.mock.method(model, method, () => { throw new Error(`Assignment changed ${model.modelName}.${method}`); });
    }
    t.mock.method(model.prototype, 'save', () => { throw new Error(`Assignment saved ${model.modelName}`); });
  }
  for (const model of [StudentProfile, AdvisorAssignment]) for (const method of ['deleteOne', 'deleteMany', 'findOneAndDelete']) {
    t.mock.method(model, method, () => { throw new Error('Assignment history was deleted'); });
  }
  let tail = Promise.resolve();
  t.mock.method(mongoose.connection, 'transaction', async (callback) => {
    const before = tail; let release; tail = new Promise((resolve) => { release = resolve; }); await before;
    state.transactions += 1;
    const saved = structuredClone({ profile: state.profile, memberships: state.memberships, assignments: state.assignments, writes: state.writes });
    try { return await callback({ testTransaction: true }); }
    catch (error) { Object.assign(state, saved); throw error; }
    finally { release(); }
  });
  return state;
}
