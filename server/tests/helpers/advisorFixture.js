import assert from 'node:assert/strict';
import { User } from '../../src/models/User.js';
import { AdvisorProfile } from '../../src/models/AdvisorProfile.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { AdvisorAssignment } from '../../src/models/AdvisorAssignment.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { Schedule } from '../../src/models/Schedule.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { Notification } from '../../src/models/Notification.js';

export const ids = {
  coordinator: '100000000000000000000001',
  advisor: '200000000000000000000001',
  profile: '300000000000000000000001',
};

function query(read) {
  return {
    select() { return this; }, sort() { return this; }, populate() { return this; },
    lean: async () => structuredClone(await read()),
    then: (resolve, reject) => Promise.resolve().then(read).then(resolve, reject),
  };
}

export function fixture(t) {
  const state = {
    role: 'coordinator', active: true, profile: null, writes: [], lookups: [],
    beforeCreate: null, beforeUpdate: null, notifications: [],
    advisor: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg',
      role: 'advisor', isActive: true, passwordHash: 'must-not-leak' },
    history: { student: { currentAdvisor: ids.advisor }, assignment: { advisor: ids.advisor, endedAt: null },
      schedule: { lastUpdatedBy: ids.advisor, entries: ['unchanged'] }, courseRecords: ['unchanged'] },
  };
  t.mock.method(User, 'findById', () => query(() => ({ _id: ids.coordinator,
    fullName: 'Test Coordinator', email: 'coordinator@guc.edu.eg', role: state.role, isActive: state.active })));
  t.mock.method(User, 'findOne', (filter) => query(() => {
    state.lookups.push(filter);
    return state.advisor && state.advisor.email === filter.email && state.advisor.role === filter.role
      ? state.advisor : null;
  }));
  t.mock.method(AdvisorProfile, 'findOne', (filter) => query(() => {
    assert.deepEqual(filter, { user: ids.advisor });
    return state.profile;
  }));
  t.mock.method(AdvisorProfile, 'create', async (input) => {
    await state.beforeCreate?.();
    const document = new AdvisorProfile(input);
    await document.validate();
    if (state.profile) {
      throw Object.assign(new Error('Duplicate membership'), { code: 11000, keyPattern: { user: 1 } });
    }
    state.profile = { _id: ids.profile, ...structuredClone(input) };
    state.writes.push({ operation: 'create', input: structuredClone(input) });
    return structuredClone(state.profile);
  });
  t.mock.method(AdvisorProfile, 'findOneAndUpdate', async (filter, update, options) => {
    await state.beforeUpdate?.();
    assert.equal(options.new, true);
    assert.equal(options.runValidators, true);
    assert.deepEqual(Object.keys(update), ['$set']);
    assert.ok(Object.keys(update.$set).every((key) => ['addedAt', 'removedAt'].includes(key)));
    const matches = state.profile && Object.entries(filter).every(([key, value]) =>
      value instanceof Date ? state.profile[key]?.getTime() === value.getTime() : state.profile[key] === value);
    if (!matches) return null;
    Object.assign(state.profile, update.$set);
    state.writes.push({ operation: 'update', filter: structuredClone(filter), update: structuredClone(update) });
    return structuredClone(state.profile);
  });

  // The advisor's in-app notification for the membership change.
  t.mock.method(Notification, 'create', async (input) => { state.notifications.push(input); return input; });

  // History and identity must survive membership changes; any write here fails the test.
  for (const model of [User, StudentProfile, AdvisorAssignment, Schedule, CourseRecord]) {
    for (const method of ['create', 'updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne',
      'deleteOne', 'deleteMany', 'findOneAndDelete', 'insertMany', 'bulkWrite']) {
      t.mock.method(model, method, () => { throw new Error(`Membership changed ${model.modelName}.${method}`); });
    }
    t.mock.method(model.prototype, 'save', () => { throw new Error(`Membership saved ${model.modelName}`); });
  }
  for (const method of ['deleteOne', 'deleteMany', 'findOneAndDelete']) {
    t.mock.method(AdvisorProfile, method, () => { throw new Error('Membership profile was deleted'); });
  }
  t.mock.method(AdvisorProfile.prototype, 'save', () => { throw new Error('Membership update was not atomic'); });

  // Also supports a coordinator dashboard in the isolated browser harness.
  t.mock.method(AcademicTerm, 'findOne', () => query(() => null));
  t.mock.method(StudentProfile, 'find', () => query(() => []));
  return state;
}

export function membership(removedAt = null) {
  return { _id: ids.profile, user: ids.advisor, addedAt: new Date('2026-10-01T09:00:00Z'), removedAt };
}

export function barrier(count = 2) {
  let reached = 0;
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  return async () => {
    if (++reached === count) release();
    await pending;
  };
}
