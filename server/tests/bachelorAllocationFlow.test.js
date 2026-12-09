import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { BachelorSeason } from '../src/models/BachelorSeason.js';
import { BachelorProject } from '../src/models/BachelorProject.js';
import { BachelorPreference } from '../src/models/BachelorPreference.js';
import { BachelorAssignment } from '../src/models/BachelorAssignment.js';
import { Course } from '../src/models/Course.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { Notification } from '../src/models/Notification.js';
import { Schedule } from '../src/models/Schedule.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';

const id = (index) => index.toString(16).padStart(24, '0');
const [a, b, c, coordinator, supervisor, outsider, seasonId, termId, projectA, projectB] = Array.from({ length: 10 }, (_, index) => id(index + 1));
function query(read) {
  const options = { populate: [] };
  const chain = { session: () => chain, select: () => chain, sort: () => chain,
    populate: (field) => { options.populate.push(field); return chain; },
    lean: async () => read(options), then: (resolve, reject) => Promise.resolve().then(() => read(options)).then(resolve, reject),
  };
  return chain;
}

test('rank, propose, review, and publish through authenticated HTTP routes', async (t) => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-bachelor-allocation-test';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  });
  const users = new Map([[a, 'student'], [b, 'student'], [c, 'student'], [coordinator, 'coordinator'],
    [supervisor, 'advisor'], [outsider, 'advisor']].map(([key, role]) => [key, { _id: key, role, isActive: true, fullName: key, email: `${key}@example.edu` }]));
  const season = { _id: seasonId, term: termId, deadline: new Date(Date.now() + 30_000),
    supervisors: [supervisor], priority: 'hours-first', phase: 'open', revision: 0 };
  const projects = [[projectA, 1], [projectB, 2]].map(([_id, capacity]) => ({
    _id, capacity, season: seasonId, supervisor, status: 'published', title: _id,
    majors: ['CS'], requiredCourses: [], minimumHours: 0,
  }));
  const courses = ['AS102', 'SM101', 'CPS402', 'RPW401'].map((code, index) => ({
    _id: id(20 + index), code, creditHours: 2, curriculum: [{ major: 'CS', semester: 1 }],
  }));
  courses.push({ _id: id(24), code: 'CSEN101', creditHours: 7, curriculum: [{ major: 'CS', semester: 1 }] });
  for (let index = 0; index < 26; index++) courses.push({
    _id: id(25 + index), code: `ELECTIVE${index}`, creditHours: 5, curriculum: [{ major: 'CS', semester: 7 }],
  });
  const profiles = [[a, 1.7], [b, 1.3], [c, 2.1]].map(([user, gpa]) => ({
    user, gpa, major: 'CS', studentType: 'normal', currentSemester: 8, studentId: user,
  }));
  const attempts = [[a, 31], [b, 29], [c, 27]].flatMap(([student, count]) => courses.slice(0, count)
    .map((course) => ({ student, course: course._id, status: 'passed' })));
  const preferences = new Map();
  const rows = [];
  const notices = new Map();
  let transaction = Promise.resolve();

  t.mock.method(mongoose.connection, 'transaction', (action) => {
    const scheduled = transaction.then(() => action({ test: true }));
    transaction = scheduled.catch(() => {});
    return scheduled;
  });
  t.mock.method(User, 'findById', (key) => query(() => users.get(key)));
  t.mock.method(User, 'find', (filter) => query(() => filter._id.$in.map((key) => users.get(key)).filter(Boolean)));
  t.mock.method(AcademicTerm, 'findById', () => query(() => ({ _id: termId, season: 'winter', academicYear: '2026/2027' })));
  t.mock.method(BachelorSeason, 'findById', () => query(() => ({ ...season })));
  t.mock.method(BachelorSeason, 'updateOne', async (filter, update) => {
    if (filter.revision != null && filter.revision !== season.revision) return { matchedCount: 0 };
    season.revision += update.$inc?.revision ?? 0;
    Object.assign(season, update.$set);
    return { matchedCount: 1 };
  });
  t.mock.method(Course, 'find', () => query(() => courses));
  t.mock.method(CourseRecord, 'find', (filter) => query(() => attempts.filter((row) => filter.student.$in.includes(row.student))));
  t.mock.method(StudentProfile, 'find', (filter) => query(() => profiles.filter((row) => filter.user.$in.includes(row.user))));
  t.mock.method(Schedule, 'find', () => query(() => []));
  t.mock.method(BachelorProject, 'find', (filter) => query(({ populate }) => projects.filter((project) =>
    (!filter._id || filter._id.$in.includes(project._id)) && (!filter.supervisor || filter.supervisor === project.supervisor)
  ).map((project) => populate.includes('supervisor') ? { ...project, supervisor: users.get(project.supervisor) } : project)));
  t.mock.method(BachelorPreference, 'find', () => query(() => [...preferences.values()]));
  t.mock.method(BachelorPreference, 'findOne', (filter) => query(() => preferences.get(filter.student) ?? null));
  t.mock.method(BachelorPreference, 'findOneAndUpdate', async (filter, update) => {
    const value = { ...preferences.get(filter.student), ...filter, ...update.$set };
    preferences.set(filter.student, value);
    return value;
  });
  t.mock.method(BachelorAssignment, 'insertMany', async (values) => rows.push(...values.map((row) => ({
    ...row, audit: [],
  }))));
  t.mock.method(BachelorAssignment, 'find', (filter) => query(({ populate }) => rows.filter((row) =>
    !filter.project || filter.project.$in.includes(row.project)
  ).map((row) => {
    if (populate.includes('student')) return { ...row, student: users.get(row.student) };
    return { ...row, audit: [...row.audit], async save() { Object.assign(row, { ...this, save: undefined }); } };
  })));
  t.mock.method(BachelorAssignment, 'findOne', (filter) => query(() => {
    const row = rows.find((item) => item.student === filter.student);
    return row ? { project: row.project, rank: row.rank, explanation: row.explanation } : null;
  }));
  t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, options) => {
    assert.ok(options.session);
    notices.set(`${filter.recipient}:${filter.dedupeKey}`, update.$setOnInsert);
  });

  async function call(user, path = '', method = 'GET', body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/bachelor-projects/${seasonId}${path}`, {
      method, headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(user)}` },
      ...(body && { body: JSON.stringify(body) }),
    });
    return { status: response.status, ...await response.json() };
  }
  assert.equal((await call(outsider)).status, 403);
  assert.equal((await call(a, '/preferences', 'PUT', { choices: [projectA, projectA], submit: true })).status, 400);
  assert.equal((await call(a, '/preferences', 'PUT', { choices: [projectB, projectA], submit: false })).status, 200);
  for (const user of [a, b, c]) {
    const result = await call(user, '/preferences', 'PUT', { choices: user === c ? [projectA] : [projectA, projectB], submit: true });
    assert.equal(result.status, 200, JSON.stringify(result));
  }
  season.deadline = new Date(0);
  assert.equal((await call(a, '/preferences', 'PUT', { choices: [projectA], submit: true })).status, 409);
  assert.equal((await call(a, '/proposal', 'POST', { revision: season.revision })).status, 403);
  const proposed = await Promise.all([call(coordinator, '/proposal', 'POST', { revision: season.revision }),
    call(coordinator, '/proposal', 'POST', { revision: season.revision })]);
  assert.deepEqual(proposed.map((result) => result.status).sort(), [200, 409]);
  assert.deepEqual(rows.map((row) => [row.student, row.project, row.rank]), [[a, projectA, 1], [b, projectB, 2], [c, null, null]]);
  assert.equal((await call(a)).data.result, undefined);
  assert.equal((await call(supervisor)).data.assignments, undefined);
  const review = await call(coordinator);
  assert.equal(review.data.demand[projectA], 3);
  assert.equal(review.data.assignments.length, 3);
  const adjust = (moves) => call(coordinator, '/proposal', 'PATCH', { moves, revision: season.revision, reason: 'Review test' });
  assert.equal((await adjust([{ student: b, project: projectA }])).status, 409);
  assert.equal((await adjust([{ student: b, project: null }])).status, 200);
  assert.equal((await adjust([{ student: b, project: projectB }])).status, 200);
  assert.equal(rows.find((row) => row.student === b).audit.length, 2);
  assert.equal((await call(coordinator, '/publication', 'POST', { revision: season.revision, confirm: true })).status, 200);
  assert.equal((await call(coordinator, '/publication', 'POST', { revision: season.revision, confirm: true })).status, 409);
  assert.equal((await call(a)).data.result.project, projectA);
  assert.equal((await call(b)).data.result.rank, 2);
  assert.equal((await call(c)).data.result.project, null);
  assert.equal((await call(supervisor)).data.assignments.length, 2);
  assert.equal(notices.size, 3);
});
