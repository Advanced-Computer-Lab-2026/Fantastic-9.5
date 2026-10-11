import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { User } from '../src/models/User.js';
import { Course } from '../src/models/Course.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { ScheduleTemplate } from '../src/models/ScheduleTemplate.js';

const ids = {
  admin: '600000000000000000000001', course: '300000000000000000000001', other: '300000000000000000000002',
  term: '100000000000000000000001', existing: '200000000000000000000001',
};

const query = (value) => ({ select() { return this; }, populate() { return this; }, sort() { return this; },
  lean: async () => structuredClone(value), then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) });

const course = { _id: ids.course, code: 'CSEN 102', name: 'Intro', creditHours: 6, type: 'core',
  lectureHours: 2, tutorialHours: 2, labHours: 2, curriculum: [{ major: 'CS', semester: 1 }],
  offeringSeasons: ['winter'], prerequisites: [] };
const session = (day, startMinute, endMinute, room) => ({ day, startMinute, endMinute, room });
const slot = (type, room = 'H1') => ({ type, groupNumber: 1, capacity: 30, sessions: [session('saturday', 495, 585, room)] });
const body = () => ({ courseId: ids.course, termId: ids.term, instructors: ['Dr. Slim Abdennadher'],
  slots: [slot('lecture', 'H1'), slot('tutorial', 'C3.201'), slot('lab', 'C7.201')] });

function fixture(t, { role = 'admin' } = {}) {
  const state = { role, offerings: [], created: [], dependencies: false };
  t.mock.method(User, 'findById', () => ({ select: async () => ({
    _id: ids.admin, role: state.role, isActive: true, fullName: 'Admin', email: 'admin@guc.edu.eg' }) }));
  t.mock.method(Course, 'findById', (id) => query(String(id) === ids.course ? course : null));
  t.mock.method(AcademicTerm, 'findById', (id) => query(String(id) === ids.term
    ? { _id: ids.term, academicYear: '2026/2027', season: state.season ?? 'winter' } : null));
  t.mock.method(CourseOffering, 'exists', async () => (state.duplicate ? { _id: ids.existing } : null));
  t.mock.method(CourseOffering, 'find', () => query(state.offerings));
  t.mock.method(CourseOffering, 'findById', (id) => query(state.created.find((item) => String(item._id) === String(id)) ?? null));
  t.mock.method(CourseOffering, 'create', async (input) => {
    const created = { _id: ids.existing, ...input, course, term: { _id: ids.term, academicYear: '2026/2027', season: 'winter' },
      slots: input.slots.map((item, index) => ({ _id: `40000000000000000000000${index}`, ...item })) };
    state.created.push(created);
    return created;
  });
  t.mock.method(Schedule, 'exists', async () => (state.dependencies ? { _id: ids.other } : null));
  t.mock.method(ScheduleTemplate, 'exists', async () => null);
  return state;
}

test('User story 22 create a course offering and its slots (isolated database mocks)', async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'local-test-secret-for-course-offering-tests';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/offerings`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  });
  const cookie = `session=${signSessionToken(ids.admin)}`;
  async function post(payload, { authenticated = true } = {}) {
    const response = await fetch(base, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: cookie } : {}) },
      body: JSON.stringify(payload) });
    return { status: response.status, ...await response.json() };
  }

  await t.test('requires a logged-in administrator', async (t) => {
    fixture(t, { role: 'coordinator' });
    assert.equal((await post(body(), { authenticated: false })).status, 401);
    assert.equal((await post(body())).status, 403);
  });

  await t.test('creates an unpublished offering with empty seats and derived remaining capacity', async (t) => {
    const state = fixture(t);
    const result = await post({ ...body(), slots: body().slots.map((item) => ({ ...item, assignedCount: 25 })) });
    assert.equal(result.status, 201);
    assert.equal(result.data.isPublished, false);
    assert.deepEqual(result.data.eligibleGroups, [{ major: 'CS', semester: 1 }]);
    assert.deepEqual(state.created[0].slots.map((item) => item.assignedCount ?? 0), [0, 0, 0]);
    assert.deepEqual(result.data.slots.map((item) => item.remainingCapacity), [30, 30, 30]);
  });

  await t.test('rejects malformed input with field-level details', async (t) => {
    const state = fixture(t);
    const result = await post({ ...body(), slots: [{ type: 'seminar', groupNumber: 0, capacity: 0,
      sessions: [session('friday', 600, 500, ' ')] }] });
    assert.equal(result.status, 400);
    assert.ok(result.error.details.length >= 5);
    assert.equal(state.created.length, 0);
  });

  await t.test('requires a group for every type with contact hours', async (t) => {
    fixture(t);
    const result = await post({ ...body(), slots: body().slots.slice(0, 2) });
    assert.equal(result.status, 400);
    assert.match(result.error.message, /needs at least one lab group/);
  });

  await t.test('requires the session count to match the contact hours', async (t) => {
    fixture(t);
    const slots = body().slots;
    slots[0].sessions.push(session('sunday', 495, 585, 'H1'));
    const result = await post({ ...body(), slots });
    assert.equal(result.status, 400);
    assert.match(result.error.message, /needs 1 weekly session/);
  });

  await t.test('rejects a term outside the course offering seasons and eligible groups outside the curriculum', async (t) => {
    const state = fixture(t);
    state.season = 'spring';
    assert.match((await post(body())).error.message, /only offered in winter/);
    state.season = 'winter';
    const result = await post({ ...body(), eligibleGroups: [{ major: 'DMET', semester: 5 }] });
    assert.equal(result.status, 400);
    assert.match(result.error.message, /not part of the DMET semester 5 curriculum/);
  });

  await t.test('allows only one offering per course and term', async (t) => {
    const state = fixture(t);
    state.duplicate = true;
    const result = await post(body());
    assert.equal(result.status, 409);
    assert.match(result.error.message, /already has an offering/);
  });

  await t.test('rejects a double-booked room in the same term', async (t) => {
    const state = fixture(t);
    state.offerings = [{ _id: ids.other, course: { code: 'MATH 103' },
      slots: [{ _id: ids.other, type: 'lecture', groupNumber: 1, sessions: [session('saturday', 540, 640, 'H1')] }] }];
    const result = await post(body());
    assert.equal(result.status, 409);
    assert.match(result.error.message, /Room H1 is already booked on saturday.*MATH 103 lecture group 1/);
  });

  await t.test('will not publish without an instructor', async (t) => {
    fixture(t);
    const result = await post({ ...body(), instructors: [], isPublished: true });
    assert.equal(result.status, 400);
    assert.match(result.error.message, /at least one instructor/);
  });
});
