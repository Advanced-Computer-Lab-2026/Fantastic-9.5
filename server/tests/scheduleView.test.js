import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { scheduleViewFixture } from './helpers/scheduleViewFixture.js';

test('User story 31 weekly schedule visibility (isolated database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-schedule-view-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}/api/schedules`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });
  async function request(state, path = '/me', { authenticated = true } = {}) {
    const response = await fetch(`${origin}${path}`, {
      headers: authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {} });
    return { status: response.status, ...await response.json() };
  }
  const staffPath = `/students/${ids.user}`;

  await t.test('normal student sees their processed schedule with courses, groups, rooms and days off', async (t) => {
    const s = scheduleViewFixture(t); const r = await request(s);
    assert.equal(r.status, 200); assert.equal(r.ok, true); assert.equal(r.data.available, true);
    assert.equal(r.data.workflowStatus, 'Schedule Assigned');
    const [course] = r.data.schedule.courses;
    assert.equal(course.code, 'CSEN 102'); assert.equal(course.name, 'Introduction to Computer Science');
    assert.deepEqual(course.groups.map((group) => [group.type, group.groupNumber]), [['lecture', 1], ['tutorial', 3]]);
    assert.deepEqual(course.groups[1].sessions[0], { day: 'monday', startMinute: 600, endMinute: 690, room: 'C7.201' });
    assert.deepEqual(r.data.schedule.daysOff, ['sunday', 'tuesday', 'wednesday', 'thursday']);
    assert.equal(r.data.schedule.totalCreditHours, 4); assert.equal(r.data.schedule.complete, true);
    assert.equal(JSON.stringify(r.data).includes('assignedCount'), false, 'seat counts are not exposed');
  });

  await t.test('normal student without a schedule gets a clear empty state', async (t) => {
    const s = scheduleViewFixture(t); s.schedule = null; const r = await request(s);
    assert.equal(r.status, 200); assert.equal(r.data.available, false); assert.equal(r.data.schedule, null);
    assert.match(r.data.message, /Coordinator assigns your study group/);
  });

  await t.test('advising student cannot see a draft and its existence is not revealed', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({}); const r = await request(s);
    assert.equal(r.status, 200); assert.equal(r.data.available, false); assert.equal(r.data.schedule, null);
    assert.equal(r.data.workflowStatus, 'Not Started'); assert.match(r.data.message, /advisor is still preparing/);
  });

  await t.test('advising student sees a complete draft marked ready for review', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({ readyForReviewAt: '2026-10-05T10:00:00Z' });
    const r = await request(s);
    assert.equal(r.data.available, true); assert.equal(r.data.workflowStatus, 'Ready for Student Review');
  });

  await t.test('advising student cannot see an incomplete draft even if it was marked ready', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({ readyForReviewAt: '2026-10-05T10:00:00Z' });
    s.schedule.entries[0].tutorialSlot = undefined;
    assert.equal((await request(s)).data.available, false);
  });

  await t.test('advising student keeps seeing the processed schedule', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({ processedAt: '2026-10-06T10:00:00Z' });
    const r = await request(s);
    assert.equal(r.data.available, true); assert.equal(r.data.workflowStatus, 'Processed');
  });

  await t.test('advisor and coordinator can view an advising student’s draft', async (t) => {
    for (const role of ['advisor', 'coordinator']) {
      const s = scheduleViewFixture(t); s.asAdvisingStudent({}); s.asStaff(role);
      const r = await request(s, staffPath);
      assert.equal(r.status, 200); assert.equal(r.data.available, true); assert.equal(r.data.workflowStatus, 'Draft');
    }
  });

  await t.test('incomplete drafts are still visible to staff, flagged as incomplete', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({}); s.asStaff('advisor');
    s.schedule.entries[0].tutorialSlot = undefined;
    const r = await request(s, staffPath);
    assert.equal(r.data.available, true); assert.equal(r.data.schedule.complete, false);
  });

  await t.test('coordinator and administrator can view a normal student’s schedule', async (t) => {
    for (const role of ['coordinator', 'admin']) {
      const s = scheduleViewFixture(t); s.asStaff(role);
      const r = await request(s, staffPath);
      assert.equal(r.status, 200); assert.equal(r.data.available, true);
    }
  });

  await t.test('advisor cannot view a normal student’s schedule', async (t) => {
    const s = scheduleViewFixture(t); s.asStaff('advisor');
    const r = await request(s, staffPath);
    assert.equal(r.status, 403); assert.match(r.error.message, /advising students/);
  });

  await t.test('students cannot use the staff endpoint, even for themselves', async (t) => {
    const s = scheduleViewFixture(t);
    assert.equal((await request(s, staffPath)).status, 403);
  });

  await t.test('requires a session', async (t) => {
    const s = scheduleViewFixture(t);
    assert.equal((await request(s, '/me', { authenticated: false })).status, 401);
  });

  await t.test('staff schedule without a term or schedule returns an empty state', async (t) => {
    const s = scheduleViewFixture(t); s.asStaff('coordinator'); s.schedule = null;
    assert.match((await request(s, staffPath)).data.message, /no schedule for winter 2026\/2027/);
    s.term = null;
    const r = await request(s, staffPath);
    assert.equal(r.data.term, null); assert.match(r.data.message, /No academic term/);
  });

  await t.test('#32 lists each registered course with its credit hours and the total', async (t) => {
    const s = scheduleViewFixture(t); s.withMath(); const { schedule } = (await request(s)).data;
    assert.deepEqual(schedule.courses.map((course) => [course.code, course.creditHours]), [['CSEN 102', 4], ['MATH 103', 8]]);
    assert.equal(schedule.totalCreditHours, 12); assert.equal(s.offeringQueries, 1);
  });

  await t.test('#33 each registered course carries its lecture, tutorial and lab details', async (t) => {
    const s = scheduleViewFixture(t); s.withMath();
    const math = (await request(s)).data.schedule.courses.find((course) => course.code === 'MATH 103');
    assert.equal(math.name, 'Maths'); assert.deepEqual(math.instructors, ['Dr. Rimon Elias', 'Dr. Amr Desouky']);
    assert.deepEqual(math.groups.map((group) => [group.type, group.groupNumber, group.sessions.length]), [['lecture', 2, 2], ['tutorial', 4, 1]]);
    assert.deepEqual(math.groups[1].sessions[0], { day: 'sunday', startMinute: 615, endMinute: 705, room: 'C3.104' });
  });

  await t.test('#32 and #33 data stays hidden with an advising student’s draft', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({});
    const r = await request(s);
    assert.equal(r.data.schedule, null); assert.equal(JSON.stringify(r.data).includes('CSEN 102'), false);
  });

  await t.test('#49 only a student’s own processed schedule can be downloaded or printed', async (t) => {
    const normal = scheduleViewFixture(t);
    assert.equal((await request(normal)).data.canExport, true);
    const ready = scheduleViewFixture(t); ready.asAdvisingStudent({ readyForReviewAt: '2026-10-05T10:00:00Z' });
    const readyResult = (await request(ready)).data;
    assert.equal(readyResult.available, true); assert.equal(readyResult.canExport, false);
    const processed = scheduleViewFixture(t); processed.asAdvisingStudent({ processedAt: '2026-10-06T10:00:00Z' });
    assert.equal((await request(processed)).data.canExport, true);
    const hidden = scheduleViewFixture(t); hidden.schedule = null;
    assert.equal((await request(hidden)).data.canExport, false);
    for (const role of ['coordinator', 'admin']) {
      const staff = scheduleViewFixture(t); staff.asStaff(role);
      assert.equal((await request(staff, staffPath)).data.canExport, false);
    }
  });

  await t.test('rejects invalid ids, unknown filters and missing students', async (t) => {
    const s = scheduleViewFixture(t); s.asStaff('coordinator');
    assert.equal((await request(s, '/students/not-an-id')).status, 400);
    assert.equal((await request(s, `${staffPath}?term=${ids.term}`)).status, 400);
    s.student = null;
    assert.equal((await request(s, staffPath)).status, 404);
  });
});
