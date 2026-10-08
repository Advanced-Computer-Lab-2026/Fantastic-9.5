import assert from 'node:assert/strict';
import { after, afterEach, before, mock, test } from 'node:test';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { signSessionToken } from '../src/services/session.service.js';
import { findCurrentTerm, getWorkflow } from '../src/services/scheduleWorkflow.service.js';

const userId = '64a000000000000000000001';
const otherId = '64a000000000000000000002';
const termId = '64a000000000000000000003';
const term = { _id: termId, season: 'winter', academicYear: '2026/2027' };
let server;
let base;

function query(value) {
  return { select() { return this; }, populate() { return this; }, sort() { return this; },
    lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
}

function fixtures({ role = 'student', studentType = 'advising', schedule = null,
  profileMissing = false, advisor = null, active = true, termMissing = false } = {}) {
  mock.method(User, 'findById', (id) => {
    assert.equal(String(id), userId);
    return query({ _id: userId, fullName: 'Profile Owner', email: 'owner@student.guc.edu.eg', role, isActive: active });
  });
  mock.method(StudentProfile, 'findOne', (filter) => {
    assert.equal(String(filter.user), userId);
    return query(profileMissing ? null : { studentId: '64-12345', studentType, major: 'CS',
      currentSemester: 5, academicStanding: 'good', currentAdvisor: advisor });
  });
  mock.method(AcademicTerm, 'findOne', () => query(termMissing ? null : term));
  mock.method(Schedule, 'findOne', (filter) => {
    assert.equal(String(filter.student), userId);
    assert.equal(String(filter.term), termId);
    return query(schedule);
  });
}

async function request(path = '/api/users/me', authenticated = true) {
  const headers = authenticated ? { Cookie: `session=${signSessionToken(userId)}` } : {};
  const response = await fetch(base + path, { headers });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  process.env.JWT_SECRET = 'profile-test-only-secret';
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterEach(() => mock.restoreAll());
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

test('profile requires an authenticated session', async () => {
  const result = await request('/api/users/me', false);
  assert.equal(result.status, 401);
  assert.equal(result.body.ok, false);
});

test('deactivated accounts cannot view their profile', async () => {
  fixtures({ active: false });
  assert.equal((await request()).status, 401);
});

test('invalid session tokens are rejected', async () => {
  const response = await fetch(base + '/api/users/me', { headers: { Cookie: 'session=invalid' } });
  assert.equal(response.status, 401);
});

for (const role of ['admin', 'coordinator', 'advisor']) {
  test(`${role} receives only their own identity fields`, async () => {
    fixtures({ role });
    const { status, body } = await request(`/api/users/me?userId=${otherId}&role=admin`);
    assert.equal(status, 200);
    assert.deepEqual(body, { ok: true, data: {
      fullName: 'Profile Owner', email: 'owner@student.guc.edu.eg', role, student: null,
    } });
    assert.equal(StudentProfile.findOne.mock.callCount(), 0);
  });
}

test('normal student receives required fields and assigned status for a processed schedule', async () => {
  fixtures({ studentType: 'normal', schedule: { processedAt: new Date(), entries: ['private'] } });
  const { status, body } = await request();
  assert.equal(status, 200);
  assert.deepEqual(body.data.student, {
    studentId: '64-12345', studentType: 'normal', major: 'CS', currentSemester: 5,
    academicStanding: 'good', assignedAdvisor: null, scheduleStatus: 'Schedule Assigned',
    term: { academicYear: '2026/2027', season: 'winter' },
  });
});

for (const [name, schedule, expected] of [
  ['absent', null, 'Not Started'],
  ['draft', { entries: ['hidden'] }, 'Draft'],
  ['review-ready', { readyForReviewAt: new Date(), entries: ['hidden'] }, 'Ready for Student Review'],
  ['processed', { readyForReviewAt: new Date(), processedAt: new Date() }, 'Processed'],
]) {
  test(`advising ${name} status is derived without exposing schedule contents`, async () => {
    fixtures({ schedule, advisor: { fullName: 'Advisor Name', email: 'advisor@guc.edu.eg', passwordHash: 'hidden' } });
    const { body } = await request(`/api/users/me?userId=${otherId}`);
    assert.equal(body.data.student.scheduleStatus, expected);
    assert.deepEqual(body.data.student.assignedAdvisor, { fullName: 'Advisor Name', email: 'advisor@guc.edu.eg' });
    assert.equal(JSON.stringify(body).includes('hidden'), false);
  });
}

test('missing advisor is represented explicitly', async () => {
  fixtures();
  assert.equal((await request()).body.data.student.assignedAdvisor, null);
});

test('missing academic profile keeps own identity available', async () => {
  fixtures({ profileMissing: true });
  const { status, body } = await request();
  assert.equal(status, 200);
  assert.equal(body.data.fullName, 'Profile Owner');
  assert.equal(body.data.student, null);
  assert.equal(Schedule.findOne.mock.callCount(), 0);
});

test('no configured term has no invented schedule status', async () => {
  fixtures({ termMissing: true });
  const { body } = await request();
  assert.equal(body.data.student.term, null);
  assert.equal(body.data.student.scheduleStatus, null);
  assert.equal(Schedule.findOne.mock.callCount(), 0);
});

test('students cannot use the directory endpoint to read another student', async () => {
  fixtures();
  assert.equal((await request(`/api/students/${otherId}`)).status, 403);
});

test('existing administrator and coordinator directory authorization remains unchanged', async () => {
  for (const role of ['admin', 'coordinator']) {
    fixtures({ role });
    // Malformed ID reaches the existing controller/service only for authorized staff.
    assert.equal((await request('/api/students/not-an-id')).status, 400);
    mock.restoreAll();
  }
});

test('current term wins over upcoming and past terms', async () => {
  mock.method(AcademicTerm, 'findOne', () => query(term));
  assert.equal(await findCurrentTerm(), term);
  assert.equal(AcademicTerm.findOne.mock.callCount(), 1);
});

test('term selection falls back to upcoming, then latest past term', async () => {
  for (const values of [[null, term], [null, null, term], [null, null, null]]) {
    let index = 0;
    mock.method(AcademicTerm, 'findOne', () => query(values[index++]));
    assert.equal(await findCurrentTerm(), values.at(-1));
    assert.equal(index, values.length);
    mock.restoreAll();
  }
});

test('shared workflow retains directory blocking steps', () => {
  assert.deepEqual(getWorkflow({ studentType: 'normal' }, null), {
    workflowStatus: 'Not Started', blockingStep: 'Schedule assignment',
  });
  assert.deepEqual(getWorkflow({ studentType: 'advising' }, {}), {
    workflowStatus: 'Draft', blockingStep: 'Advisor review',
  });
});

test('an unprocessed normal-student schedule is not reported as assigned', async () => {
  fixtures({ studentType: 'normal', schedule: { readyForReviewAt: new Date() } });
  assert.equal((await request()).body.data.student.scheduleStatus, 'Not Started');
});
