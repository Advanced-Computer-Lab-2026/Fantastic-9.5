import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { ScheduleTemplate } from '../src/models/ScheduleTemplate.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';

const ids = {
  term: '100000000000000000000001', offering: '200000000000000000000001',
  course: '300000000000000000000001', lecture: '400000000000000000000001',
  tutorial: '400000000000000000000002', other: '500000000000000000000001',
  user: '600000000000000000000001',
};

function fixture(t) {
  const state = {
    role: 'coordinator', active: true, termExists: true, duplicate: false,
    created: [], queries: [], createError: null,
    terms: [{ _id: ids.term, academicYear: '2026/2027', season: 'winter' }],
    offerings: [{
      _id: ids.offering, term: ids.term, isPublished: true,
      eligibleGroups: [{ major: 'CS', semester: 1 }],
      course: { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science', creditHours: 4,
        lectureHours: 2, tutorialHours: 2, labHours: 0 },
      slots: [
        { _id: ids.lecture, type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 20,
          sessions: [{ day: 'saturday', startMinute: 480, endMinute: 600, room: 'C1' }] },
        { _id: ids.tutorial, type: 'tutorial', groupNumber: 1, capacity: 20, assignedCount: 0,
          sessions: [{ day: 'saturday', startMinute: 600, endMinute: 720, room: 'C2' }] },
      ],
    }],
  };
  t.mock.method(User, 'findById', () => ({ select: async () => ({
    _id: ids.user, role: state.role, isActive: state.active, fullName: 'Test Coordinator', email: 'test@guc.edu.eg',
  }) }));
  t.mock.method(AcademicTerm, 'exists', async () => state.termExists ? { _id: ids.term } : null);
  t.mock.method(AcademicTerm, 'find', () => ({ sort: () => ({ select: () => ({ lean: async () => state.terms }) }) }));
  t.mock.method(ScheduleTemplate, 'exists', async () => state.duplicate ? { _id: ids.other } : null);
  t.mock.method(CourseOffering, 'find', (query) => {
    state.queries.push(query);
    return { populate: () => ({ lean: async () => state.offerings }) };
  });
  t.mock.method(ScheduleTemplate, 'create', async (input) => {
    if (state.createError) throw state.createError;
    const document = new ScheduleTemplate(input);
    await document.validate();
    state.created.push(input);
    return document;
  });
  return state;
}

function payload() {
  return { term: ids.term, major: 'CS', semester: 1, groupNumber: 3,
    entries: [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }] };
}

test('User story 28 HTTP routes and business rules (isolated database mocks)', async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'local-test-secret-for-schedule-template-tests';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/schedule-templates`;
  const cookie = `session=${signSessionToken(ids.user)}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });

  async function request(body = payload(), { path = '', method = 'POST', authenticated = true } = {}) {
    const response = await fetch(`${base}${path}`, { method,
      headers: { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: cookie } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, ...await response.json() };
  }

  await t.test('creates a draft with all required slots, accepts adjacent meetings, and does not reserve seats', async (t) => {
    const state = fixture(t);
    const before = structuredClone(state.offerings);
    const result = await request();
    assert.equal(result.status, 201);
    assert.equal(result.ok, true);
    assert.equal(result.data.isPublished, false);
    assert.equal(result.data.groupNumber, 3);
    assert.equal(state.created.length, 1);
    assert.deepEqual(state.offerings, before);
    assert.deepEqual(state.created[0], { ...payload(), isPublished: false });
  });

  await t.test('requires authentication for options and creation', async () => {
    assert.equal((await request(payload(), { authenticated: false })).status, 401);
    assert.equal((await request(null, { path: '/options', method: 'GET', authenticated: false })).status, 401);
  });

  for (const role of ['admin', 'advisor', 'student']) {
    await t.test(`rejects ${role} access to both routes`, async (t) => {
      const state = fixture(t); state.role = role;
      assert.equal((await request()).status, 403);
      assert.equal((await request(null, { path: '/options', method: 'GET' })).status, 403);
      assert.equal(state.created.length, 0);
    });
  }

  await t.test('rejects a deactivated Coordinator', async (t) => {
    const state = fixture(t); state.active = false;
    assert.equal((await request()).status, 401);
  });

  await t.test('loads metadata, eligible published offerings, required slot types and derived capacity', async (t) => {
    const state = fixture(t);
    const metadata = await request(null, { path: '/options', method: 'GET' });
    assert.equal(metadata.status, 200);
    assert.deepEqual(metadata.data.offerings, []);
    assert.equal(metadata.data.terms.length, 1);
    const result = await request(null, { path: `/options?term=${ids.term}&major=CS&semester=1`, method: 'GET' });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.offerings[0].requiredSlotTypes, ['lecture', 'tutorial']);
    assert.equal(result.data.offerings[0].slots[0].remainingCapacity, 0);
    assert.deepEqual(state.queries[0], { term: ids.term, isPublished: true,
      eligibleGroups: { $elemMatch: { major: 'CS', semester: 1 } } });
  });

  await t.test('handles an empty options database', async (t) => {
    const state = fixture(t); state.terms = [];
    const result = await request(null, { path: '/options', method: 'GET' });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.terms, []);
  });

  for (const [label, mutate] of [
    ['malformed term', (input) => { input.term = { $ne: null }; }],
    ['invalid major', (input) => { input.major = 'invalid'; }],
    ['fractional semester', (input) => { input.semester = 1.5; }],
    ['out of range semester', (input) => { input.semester = 0; }],
    ['zero study group', (input) => { input.groupNumber = 0; }],
    ['fractional study group', (input) => { input.groupNumber = 1.5; }],
    ['empty entries', (input) => { input.entries = []; }],
    ['duplicate courses', (input) => { input.entries.push({ ...input.entries[0] }); }],
    ['null entry', (input) => { input.entries = [null]; }],
    ['malformed slot', (input) => { input.entries[0].lectureSlot = 'invalid'; }],
    ['publication injection', (input) => { input.isPublished = true; }],
    ['role injection', (input) => { input.role = 'coordinator'; }],
  ]) {
    await t.test(`rejects ${label} before database writes`, async (t) => {
      const state = fixture(t); const input = payload(); mutate(input);
      const result = await request(input);
      assert.equal(result.status, 400);
      assert.equal(result.ok, false);
      assert.equal(state.created.length, 0);
      assert.equal(state.queries.length, 0);
    });
  }

  await t.test('rejects malformed or incomplete options filters', async (t) => {
    fixture(t);
    for (const query of [`term=${ids.term}`, `term=${ids.term}&major=CS&semester=1.5`, 'role=coordinator']) {
      assert.equal((await request(null, { path: `/options?${query}`, method: 'GET' })).status, 400);
    }
  });

  for (const [label, mutate, status] of [
    ['missing term', (s) => { s.termExists = false; }, 404],
    ['existing study group', (s) => { s.duplicate = true; }, 409],
    ['concurrent duplicate', (s) => { s.createError = Object.assign(new Error('Duplicate key'), { code: 11000 }); }, 409],
    ['missing offering', (s) => { s.offerings = []; }, 400],
    ['unpublished offering', (s) => { s.offerings[0].isPublished = false; }, 400],
    ['wrong term offering', (s) => { s.offerings[0].term = ids.other; }, 400],
    ['ineligible major', (s) => { s.offerings[0].eligibleGroups[0].major = 'DMET'; }, 400],
    ['ineligible semester', (s) => { s.offerings[0].eligibleGroups[0].semester = 2; }, 400],
    ['deleted course', (s) => { s.offerings[0].course = null; }, 400],
    ['no meeting sessions', (s) => { s.offerings[0].slots[0].sessions = []; }, 400],
    ['clashing groups', (s) => { s.offerings[0].slots[1].sessions[0].startMinute = 599; }, 409],
  ]) {
    await t.test(`rejects ${label}`, async (t) => {
      const state = fixture(t); mutate(state);
      const result = await request();
      assert.equal(result.status, status, JSON.stringify(result));
      assert.equal(result.ok, false);
      assert.equal(state.created.length, 0);
      assert.match(result.error.message, /.+/);
    });
  }

  for (const [label, mutate] of [
    ['missing required tutorial', (input) => { delete input.entries[0].tutorialSlot; }],
    ['wrong slot type', (input) => { input.entries[0].lectureSlot = ids.tutorial; }],
    ['slot from another offering', (input) => { input.entries[0].lectureSlot = ids.other; }],
    ['unneeded lab slot', (input) => { input.entries[0].labSlot = ids.other; }],
  ]) {
    await t.test(`rejects ${label}`, async (t) => {
      const state = fixture(t); const input = payload(); mutate(input);
      assert.equal((await request(input)).status, 400);
      assert.equal(state.created.length, 0);
    });
  }

  await t.test('checks every weekly session for cross-course conflicts', async (t) => {
    const state = fixture(t);
    const second = structuredClone(state.offerings[0]);
    second._id = ids.other; second.course._id = ids.other; second.course.code = 'MATH 103';
    second.slots[0].sessions = [{ day: 'sunday', startMinute: 480, endMinute: 600, room: 'A1' },
      { day: 'saturday', startMinute: 500, endMinute: 620, room: 'A1' }];
    state.offerings.push(second);
    const input = payload(); input.entries.push({ ...input.entries[0], offering: ids.other });
    assert.equal((await request(input)).status, 409);
    assert.equal(state.created.length, 0);
  });

  await t.test('supports courses with no contact-hour breakdown using their available groups', async (t) => {
    const state = fixture(t);
    Object.assign(state.offerings[0].course, { lectureHours: 0, tutorialHours: 0, labHours: 0 });
    assert.equal((await request()).status, 201);
  });
});
