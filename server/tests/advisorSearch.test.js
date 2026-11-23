import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AdvisorProfile } from '../src/models/AdvisorProfile.js';
import { User } from '../src/models/User.js';
import { searchAdvisors } from '../src/services/advisor.service.js';
import * as advisorController from '../src/controllers/advisor.controller.js';

// Manage advisors search suggestions (isolated database mocks).
const coordinator = { id: '400000000000000000000044', role: 'coordinator' };
const users = [
  { _id: '400000000000000000000001', role: 'advisor', fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg', isActive: true },
  { _id: '400000000000000000000002', role: 'advisor', fullName: 'Mona Adel', email: 'mona.adel@guc.edu.eg', isActive: false },
  { _id: '400000000000000000000003', role: 'coordinator', fullName: 'Amr Coordinator', email: 'amr.c@guc.edu.eg', isActive: true },
];
const matches = (user, filter) => Object.entries(filter).every(([key, value]) => {
  if (key === '$and') return value.every((part) => matches(user, part));
  if (key === '$or') return value.some((part) => matches(user, part));
  return value instanceof RegExp ? value.test(user[key]) : user[key] === value;
});
function mockDb(t, profiles = []) {
  const seen = {};
  t.mock.method(User, 'find', (filter) => {
    seen.filter = filter;
    const chain = { select: () => chain, sort: () => chain, limit: (n) => { seen.limit = n; return chain; },
      lean: async () => users.filter((user) => matches(user, filter)) };
    return chain;
  });
  t.mock.method(AdvisorProfile, 'find', () => ({ lean: async () => profiles }));
  return seen;
}

test('Manage advisors search suggestions', async (t) => {
  await t.test('matches advisors by name or email, with their membership', async (t) => {
    const seen = mockDb(t, [{ user: '400000000000000000000001', removedAt: null, addedAt: new Date('2026-01-01') }]);
    const { advisors } = await searchAdvisors('amr', coordinator);
    assert.deepEqual(advisors.map((advisor) => advisor.email), ['amr.talaat@guc.edu.eg']);
    assert.equal(advisors[0].isInAdvisingSystem, true);
    assert.equal(seen.filter.role, 'advisor');
    assert.equal(seen.limit, 200);
    assert.deepEqual((await searchAdvisors('mona.adel@', coordinator)).advisors.map((advisor) => [advisor.fullName, advisor.isActive, advisor.isInAdvisingSystem]),
      [['Mona Adel', false, false]]);
  });
  await t.test('every typed word must match', async (t) => {
    mockDb(t);
    assert.equal((await searchAdvisors('amr adel', coordinator)).advisors.length, 0);
    assert.equal((await searchAdvisors('talaat amr', coordinator)).advisors.length, 1);
  });
  await t.test('an empty search lists every advisor, and only advisors', async (t) => {
    const seen = mockDb(t);
    const { advisors } = await searchAdvisors('   ', coordinator);
    assert.deepEqual(advisors.map((advisor) => advisor.fullName), ['Amr Talaat', 'Mona Adel']);
    assert.deepEqual(seen.filter, { role: 'advisor' });
  });
  await t.test('only Coordinators may search', async () => {
    for (const role of ['advisor', 'admin', 'student']) {
      await assert.rejects(searchAdvisors('amr', { id: coordinator.id, role }), /Only Coordinators/);
    }
  });
  await t.test('the controller accepts only a short "q"', async (t) => {
    mockDb(t);
    const call = (query) => new Promise((resolve, reject) => {
      advisorController.searchAdvisors({ query, user: coordinator }, { status: () => ({ json: resolve }), json: resolve }).catch(reject);
    });
    await assert.rejects(call({ q: 'amr', email: 'x' }), /single "q"/);
    await assert.rejects(call({ q: 'a'.repeat(101) }), /at most 100/);
    await assert.rejects(call({ q: ['a', 'b'] }), /single "q"/);
  });
});
