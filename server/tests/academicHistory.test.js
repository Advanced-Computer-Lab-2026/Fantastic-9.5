import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { getAcademicHistory, getTranscript } from '../src/services/student.service.js';
import { signSessionToken } from '../src/services/session.service.js';
import { academicHistoryFixture, ids } from './helpers/academicHistoryFixture.js';

test('Requirements 54–56 academic history and transcript access (isolated mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'academic-history-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  const history = (student = ids.student) => `/api/students/${student}/academic-history`;
  const transcript = (student = ids.student, year = '2025/2026') => `/api/students/${student}/transcript?academicYear=${encodeURIComponent(year)}`;
  async function request(path = history(), actor = ids.student, authenticated = true) {
    const response = await fetch(base + path, { headers: authenticated ? { Cookie: `session=${signSessionToken(actor)}` } : {} });
    return { status: response.status, body: await response.json(), headers: response.headers };
  }

  for (const path of [history(), transcript()]) {
    await t.test(`${path} requires an active session`, async (t) => {
      const state = academicHistoryFixture(t);
      assert.equal((await request(path, ids.student, false)).status, 401);
      state.users[0].isActive = false;
      assert.equal((await request(path)).status, 401);
      assert.equal(CourseRecord.find.mock.callCount(), 0);
    });
    await t.test(`${path} rejects administrators and normal students`, async (t) => {
      academicHistoryFixture(t);
      assert.equal((await request(path, ids.admin)).status, 403);
      const ownPath = path.replace(ids.student, ids.normal);
      assert.equal((await request(ownPath, ids.normal)).status, 403);
      assert.equal(CourseRecord.find.mock.callCount(), 0);
    });
    for (const actor of [ids.student, ids.advisor, ids.coordinator]) {
      await t.test(`${actor} can read the advising student through ${path}`, async (t) => {
        academicHistoryFixture(t);
        const result = await request(path, actor);
        assert.equal(result.status, 200); assert.equal(result.body.ok, true);
        assert.equal(result.body.data.student.userId, ids.student);
        assert.equal(result.headers.get('cache-control'), 'no-store');
        assert.equal(JSON.stringify(result.body).includes('PRIVATE'), false);
      });
    }
  }
  await t.test('students cannot read another student even with forged query fields', async (t) => {
    academicHistoryFixture(t);
    for (const path of [history(ids.other), transcript(ids.other)]) assert.equal((await request(path)).status, 403);
    assert.equal(StudentProfile.findOne.mock.callCount(), 0);
    assert.equal(CourseRecord.find.mock.callCount(), 0);
    assert.equal((await request(`${history()}?userId=${ids.other}&role=coordinator`)).status, 400);
    assert.equal((await request(`${transcript()}&userId=${ids.other}`)).status, 400);
  });
  await t.test('ownership is also enforced when the services are called directly', async (t) => {
    academicHistoryFixture(t);
    for (const actor of [{ id: ids.other, role: 'student' }, { id: ids.admin, role: 'admin' }, undefined]) {
      await assert.rejects(() => getAcademicHistory(ids.student, actor), { statusCode: 403 });
      await assert.rejects(() => getTranscript(ids.student, '2025/2026', actor), { statusCode: 403 });
    }
  });
  await t.test('completed hours count unique passes; failed, unattended, current and foreign passes earn no hours', async (t) => {
    const state = academicHistoryFixture(t); const before = structuredClone(state.records);
    const result = (await request()).body.data;
    assert.deepEqual(result.student, { userId: ids.student, fullName: 'Omar Khaled', email: 'student@student.guc.edu.eg',
      studentId: '64-100', faculty: 'MET', major: 'CS', gpa: 2.3, currentSemester: 5,
      assignedAdvisor: { fullName: 'advisor user', email: 'advisor@guc.edu.eg' }, completedHours: 2 });
    assert.equal(result.completedCourses.length, 1);
    assert.equal(result.completedCourses[0].grade, '1.7');
    assert.deepEqual(result.currentCourses.map((item) => item.course.code), ['CSEN 101']);
    assert.deepEqual(result.remainingCourses.map((item) => item.code), ['CSEN 102', 'CSEN 103', 'CSEN 104', 'CSEN 106']);
    const future = result.remainingCourses.find((item) => item.code === 'CSEN 104');
    assert.equal(future.creditHours, 6); assert.deepEqual(future.offeringSeasons, ['winter', 'summer']);
    assert.equal(future.prerequisites[0].code, 'CSEN 100');
    assert.deepEqual(result.academicYears, ['2025/2026', '2024/2025']);
    assert.deepEqual(state.records, before);
  });
  await t.test('transcripts include every attempt, all five sittings, grades and only the chosen year', async (t) => {
    academicHistoryFixture(t);
    const data = (await request(transcript())).body.data;
    assert.equal(data.academicYear, '2025/2026');
    assert.deepEqual(data.sittings.map((item) => item.sitting), ['winter', 'spring', 'summer', 'makeup1', 'makeup2']);
    assert.equal(data.sittings.flatMap((item) => item.results).length, 6);
    assert.equal(data.sittings[0].results[0].status, 'current'); assert.equal(data.sittings[0].results[0].grade, null);
    assert.equal(data.sittings[2].results[0].status, 'unattended');
    assert.equal(data.sittings[4].results[0].grade, 'F');
    const previous = (await request(transcript(ids.student, '2024/2025'))).body.data;
    assert.deepEqual(previous.sittings.map((item) => item.sitting), ['winter', 'makeup1']);
    assert.deepEqual(previous.sittings.flatMap((item) => item.results).map((item) => item.grade), ['5.0', '2.7']);
  });
  await t.test('download revalidation rejects a session deactivated after displaying a transcript', async (t) => {
    const state = academicHistoryFixture(t);
    assert.equal((await request(transcript())).status, 200);
    state.users[0].isActive = false;
    assert.equal((await request(transcript())).status, 401);
  });
  await t.test('missing profile, attended year, GPA, advisor and records have explicit responses', async (t) => {
    const state = academicHistoryFixture(t);
    assert.equal((await request(transcript(ids.student, '2023/2024'))).status, 404);
    state.records = []; state.profiles[0].gpa = null; state.profiles[0].currentAdvisor = null;
    const result = (await request()).body.data;
    assert.deepEqual(result.completedCourses, []); assert.deepEqual(result.currentCourses, []);
    assert.deepEqual(result.academicYears, []); assert.equal(result.student.completedHours, 0);
    assert.equal(result.student.gpa, null); assert.equal(result.student.assignedAdvisor, null);
    state.profiles = [];
    assert.equal((await request()).status, 404);
  });
  await t.test('orphaned course references retain their transcript attempt and grade', async (t) => {
    const state = academicHistoryFixture(t); state.records[1].course = null;
    const result = (await request(transcript(ids.student, '2024/2025'))).body.data;
    assert.equal(result.sittings[1].results[0].course.name, 'Course no longer in catalogue');
    assert.equal(result.sittings[1].results[0].grade, '2.7');
  });
  await t.test('validates IDs and academic-year shapes before academic data access', async (t) => {
    academicHistoryFixture(t);
    for (const path of [history('bad-id'), transcript('bad-id'), `/api/students/${ids.student}/transcript`,
      ...['', '2025', '2025/2027', '2025-2026', '2025/2026&academicYear=2024/2025', '2025/2026&academicYear[x]=2025'].map((year) =>
        `/api/students/${ids.student}/transcript?academicYear=${year}`)]) {
      assert.equal((await request(path)).status, 400, path);
    }
    assert.equal(CourseRecord.find.mock.callCount(), 0);
  });
  await t.test('advisors can select any advising student but cannot list or open normal students', async (t) => {
    academicHistoryFixture(t);
    const directory = await request('/api/students', ids.advisor);
    assert.equal(directory.status, 200);
    assert.deepEqual(directory.body.data.students.map((item) => item.userId).sort(), [ids.student, ids.other].sort());
    assert.equal((await request('/api/students?studentType=normal', ids.advisor)).body.data.students.length, 0);
    assert.equal((await request(`/api/students/${ids.other}`, ids.advisor)).status, 200);
    assert.equal((await request(`/api/students/${ids.normal}`, ids.advisor)).status, 403);
    assert.equal((await request(history(ids.normal), ids.coordinator)).status, 403);
    assert.equal((await request('/api/students', ids.student)).status, 403);
  });
});
