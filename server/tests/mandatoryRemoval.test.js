import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { captureCoordinatorNotifications } from './helpers/coordinatorNotificationCapture.js';
import { mandatoryRemovalFixture, ids } from './helpers/mandatoryRemovalFixture.js';

test('Stories 64 and 69 mandatory-course removal (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'mandatory-removal-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/students/advising/${ids.student}/mandatory-course-removals`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function call(state, method = 'GET', body, suffix = '', authenticated = true) {
    const response = await fetch(base + suffix, { method, headers: { 'Content-Type': 'application/json',
      ...(authenticated && { Cookie: `session=${signSessionToken(state.actor._id)}` }) },
      ...(body !== undefined && { body: JSON.stringify(body) }) });
    return { status: response.status, ...await response.json() };
  }
  const body = (fields = {}) => ({ courseId: ids.course, reasonType: 'makeup1', reason: ' Eligible for first makeup. ', ...fields });
  async function decide(s, fields = {}) {
    s.actor.role = 'coordinator';
    return call(s, 'PATCH', { decision: 'approved', decisionNote: ' Verified academic records. ', expectedVersion: 0, ...fields }, `/${ids.request}`);
  }
  function passedHours(s, hours) {
    for (let index = 0; hours > 0; index++) {
      const id = (0x900000000000000000000000n + BigInt(index)).toString(16), creditHours = Math.min(8, hours);
      s.courses.push({ _id: id, code: `PASS ${index}`, name: 'Completed course', creditHours });
      s.records.push({ student: ids.student, course: id, status: 'passed', academicYear: '2024/2025', sitting: 'winter' });
      hours -= creditHours;
    }
  }
  function addPair(s) {
    const course = { ...s.courses[0], _id: ids.other, code: 'CSEN 502', name: 'Other CS course' }; s.courses.push(course);
    s.records.push({ student: ids.student, course: ids.other, status: 'failed', academicYear: '2025/2026', sitting: 'winter' });
  }

  await t.test('request records actor and reason without removing course or requiring #60', async (t) => {
    const s = mandatoryRemovalFixture(t), seats = structuredClone(s.offerings), entries = structuredClone(s.schedule.entries);
    const notifications = captureCoordinatorNotifications(t, ids.coordinator);
    const r = await call(s, 'POST', body()); assert.equal(r.status, 201, JSON.stringify(r));
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].title, 'Mandatory-course removal needs review');
    assert.deepEqual(notifications[0].related, { kind: 'mandatoryCourseRemovalRequest', item: ids.request });
    assert.equal(s.removals[0].requestedBy, ids.advisor); assert.equal(s.removals[0].reason, 'Eligible for first makeup.');
    assert.equal(s.removals[0].reasonCategory, 'incorrectDesignation'); assert.equal(s.removals[0].decision, null);
    assert.deepEqual(s.offerings, seats); assert.deepEqual(s.schedule.entries, entries); assert.equal(s.schedule.__v, 1);
    assert.equal(r.data.courses.length, 1); assert.equal(r.data.requests[0].decision, null);
    assert.equal((await call(s, 'POST', body())).status, 409);
  });
  await t.test('request can start without a schedule and creates only a private empty draft', async (t) => {
    const s = mandatoryRemovalFixture(t); s.schedule = null;
    assert.equal((await call(s, 'POST', body())).status, 201);
    assert.deepEqual(s.schedule.entries, []); assert.equal(s.schedule.readyForReviewAt, null);
  });
  await t.test('approval removes the mandatory course, releases every seat and invalidates Ready', async (t) => {
    const s = mandatoryRemovalFixture(t); s.schedule.readyForReviewAt = new Date(); s.schedule.readyForReviewBy = ids.advisor;
    await call(s, 'POST', body()); const r = await decide(s);
    assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.data.courses.length, 0);
    assert.deepEqual(s.schedule.entries, []); assert.equal(s.schedule.readyForReviewAt, null); assert.equal(s.schedule.readyForReviewBy, null);
    assert.deepEqual(s.offerings[0].slots.map((slot) => slot.assignedCount), [19, 19, 19]);
    assert.equal(s.removals[0].decision, 'approved'); assert.equal(s.removals[0].decisionNote, 'Verified academic records.');
    assert.equal(s.schedule.__v, 2); assert.equal((await decide(s)).status, 409);
  });
  await t.test('rejection preserves course, schedule, readiness and seats', async (t) => {
    const s = mandatoryRemovalFixture(t); await call(s, 'POST', body());
    const before = structuredClone({ schedule: s.schedule, offerings: s.offerings });
    assert.equal((await decide(s, { decision: 'rejected' })).status, 200);
    assert.deepEqual(s.schedule, before.schedule); assert.deepEqual(s.offerings, before.offerings);
    s.actor.role = 'advisor'; assert.equal((await call(s, 'POST', body())).status, 201);
  });
  await t.test('approval updates the existing mandatory-course endpoint without altering academic history', async (t) => {
    const s = mandatoryRemovalFixture(t); const original = structuredClone(s.records);
    const url = base.replace('mandatory-course-removals', 'mandatory-courses');
    const view = async () => {
      const response = await fetch(url, { headers: { Cookie: `session=${signSessionToken(s.actor._id)}` } });
      assert.equal(response.status, 200); return (await response.json()).data.mandatoryCourses;
    };
    assert.equal((await view()).length, 1);
    await call(s, 'POST', body()); await decide(s);
    assert.equal((await view()).length, 0); assert.deepEqual(s.records, original);
    s.removals[0].term = ids.other; assert.equal((await view()).length, 1, 'the exemption belongs to one term');
  });
  await t.test('approval preserves other courses and their seats', async (t) => {
    const s = mandatoryRemovalFixture(t); addPair(s);
    const other = { ...structuredClone(s.offerings[0]), _id: ids.other, course: s.courses[1] };
    s.offerings.push(other); s.schedule.entries.push({ ...s.schedule.entries[0], offering: ids.other });
    await call(s, 'POST', body()); assert.equal((await decide(s)).status, 200);
    assert.equal(s.schedule.entries.length, 1); assert.equal(s.schedule.entries[0].offering, ids.other);
    assert.deepEqual(s.offerings[1].slots.map((slot) => slot.assignedCount), [20, 20, 20]);
  });
  await t.test('request creation and processing serialize against the same schedule', async (t) => {
    const s = mandatoryRemovalFixture(t);
    const processing = async () => {
      const response = await fetch(base.replace('mandatory-course-removals', 'schedule-draft/process'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: `session=${signSessionToken(s.actor._id)}` },
        body: JSON.stringify({ expectedVersion: 0 }),
      });
      return response.status;
    };
    const [requested, processed] = await Promise.all([call(s, 'POST', body()), processing()]);
    assert.ok(requested.status === 201 && processed === 409 || requested.status === 409 && processed === 200);
    assert.ok(!s.schedule.processedAt || s.removals.length === 0, 'a processed schedule cannot acquire a Pending removal');
  });
  await t.test('second makeup allows only one or two outstanding failed courses', async (t) => {
    const s = mandatoryRemovalFixture(t); addPair(s);
    assert.equal((await call(s, 'POST', body({ reasonType: 'makeup2' }))).status, 201);
    await decide(s, { decision: 'rejected' }); s.actor.role = 'advisor';
    s.records.push({ student: ids.student, course: '500000000000000000000002', status: 'failed', academicYear: '2025/2026', sitting: 'winter' });
    s.courses.push({ ...s.courses[0], _id: '500000000000000000000002', code: 'MATH 501' });
    assert.equal((await call(s, 'POST', body({ reasonType: 'makeup2' }))).status, 400);
    assert.equal((await call(s, 'POST', body({ reasonType: 'makeup1' }))).status, 201, 'first makeup is not subject to the two-course limit');
  });
  await t.test('unattended courses qualify for first makeup but not second makeup', async (t) => {
    const s = mandatoryRemovalFixture(t); s.records[0].status = 'unattended';
    assert.equal((await call(s, 'POST', body({ reasonType: 'makeup2' }))).status, 400);
    assert.equal((await call(s, 'POST', body())).status, 201);
  });
  await t.test('consumed makeup attempts cannot be reused; newer regular failures allow a new first makeup', async (t) => {
    const s = mandatoryRemovalFixture(t); s.records[0].sitting = 'makeup2';
    assert.equal((await call(s, 'POST', body())).status, 400);
    assert.equal((await call(s, 'POST', body({ reasonType: 'makeup2' }))).status, 400);
    s.records.push({ ...s.records[0], academicYear: '2026/2027', sitting: 'winter' });
    assert.equal((await call(s, 'POST', body())).status, 201);
  });
  await t.test('completed hours are unique passed credits and must be strictly greater than 157', async (t) => {
    const s = mandatoryRemovalFixture(t); passedHours(s, 157);
    s.records.push({ ...s.records[1], academicYear: '2023/2024' });
    assert.equal((await call(s)).data.completedHours, 157);
    assert.equal((await call(s, 'POST', body({ reasonType: 'completedHours' }))).status, 400);
    const extra = { _id: '9000000000000000000000ff', code: 'PASS EXTRA', name: 'Extra course', creditHours: 1 };
    s.courses.push(extra); s.records.push({ student: ids.student, course: extra._id, status: 'passed', academicYear: '2024/2025', sitting: 'winter' });
    assert.equal((await call(s, 'POST', body({ reasonType: 'completedHours' }))).status, 201);
    assert.equal(s.removals[0].reasonCategory, 'deferral');
  });
  await t.test('restricted pairs require a named relevant course and Coordinator verification', async (t) => {
    const s = mandatoryRemovalFixture(t); addPair(s);
    const pair = body({ reasonType: 'restrictedPair', conflictingCourse: ids.other });
    assert.equal((await call(s, 'POST', { ...pair, conflictingCourse: ids.course })).status, 400);
    assert.equal((await call(s, 'POST', pair)).status, 201);
    assert.equal((await decide(s)).status, 400);
    assert.equal((await decide(s, { confirmRestrictedPair: true })).status, 200);
    assert.equal(s.removals[0].restrictedPairVerifiedBy, ids.advisor);
  });
  await t.test('approval rechecks eligibility and leaves a stale request rejectable', async (t) => {
    const s = mandatoryRemovalFixture(t); await call(s, 'POST', body());
    s.records.push({ ...s.records[0], status: 'passed', sitting: 'makeup1' });
    assert.equal((await decide(s)).status, 409); assert.equal(s.removals[0].decision, null);
    assert.equal((await decide(s, { decision: 'rejected' })).status, 200);
  });
  await t.test('processed schedules require reopening for requests and approvals, but allow rejection', async (t) => {
    const s = mandatoryRemovalFixture(t); s.schedule.processedAt = new Date();
    assert.equal((await call(s, 'POST', body())).status, 409); s.schedule.processedAt = null;
    await call(s, 'POST', body()); s.schedule.processedAt = new Date();
    assert.equal((await decide(s)).status, 409); assert.equal((await decide(s, { decision: 'rejected' })).status, 200);
  });
  await t.test('a course with Pending slot changes cannot be removed until those requests resolve', async (t) => {
    const s = mandatoryRemovalFixture(t); await call(s, 'POST', body());
    s.slotRequests.push({ student: ids.student, term: ids.term, offering: ids.offering, status: 'pending' });
    assert.equal((await decide(s)).status, 409);
    s.slotRequests[0].status = 'rejected'; assert.equal((await decide(s)).status, 200);
  });
  for (const failure of ['seatFailure', 'concurrent', 'decisionConflict']) {
    await t.test(`approval rolls back on ${failure}`, async (t) => {
      const s = mandatoryRemovalFixture(t); await call(s, 'POST', body());
      const before = structuredClone({ schedule: s.schedule, removals: s.removals, offerings: s.offerings }); s[failure] = true;
      assert.equal((await decide(s)).status, 409);
      assert.deepEqual(s.schedule, before.schedule); assert.deepEqual(s.removals, before.removals); assert.deepEqual(s.offerings, before.offerings);
    });
  }
  await t.test('concurrent decisions release seats exactly once', async (t) => {
    const s = mandatoryRemovalFixture(t); await call(s, 'POST', body()); s.actor.role = 'coordinator';
    const results = await Promise.all([decide(s), decide(s)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.deepEqual(s.offerings[0].slots.map((slot) => slot.assignedCount), [19, 19, 19]);
  });
  await t.test('enforces role, assignment, session and student type', async (t) => {
    const s = mandatoryRemovalFixture(t); s.assigned = false;
    assert.equal((await call(s)).status, 403); assert.equal((await call(s, 'POST', body())).status, 403); s.assigned = true;
    for (const role of ['student', 'admin', 'coordinator']) { s.actor.role = role; assert.equal((await call(s, 'POST', body())).status, 403); }
    s.actor.role = 'advisor'; assert.equal((await call(s, 'POST', body(), '', false)).status, 401);
    await call(s, 'POST', body()); assert.equal((await call(s, 'PATCH', { decision: 'approved', decisionNote: 'OK', expectedVersion: 0 }, `/${ids.request}`)).status, 403);
    s.profile.studentType = 'normal'; s.actor.role = 'coordinator'; assert.equal((await call(s)).status, 404);
  });
  await t.test('validates bodies, required notes, versions, IDs and foreign requests', async (t) => {
    const s = mandatoryRemovalFixture(t);
    for (const invalid of [{}, body({ reason: '  ' }), body({ reason: 'a'.repeat(1001) }), body({ reasonType: 'other' }),
      body({ courseId: { $ne: null } }), body({ student: ids.other }), body({ conflictingCourse: ids.other })]) {
      assert.equal((await call(s, 'POST', invalid)).status, 400);
    }
    await call(s, 'POST', body()); s.actor.role = 'coordinator';
    for (const invalid of [{ decision: 'approved', expectedVersion: 0 }, { decision: 'rejected', decisionNote: '  ', expectedVersion: 0 },
      { decision: 'approved', decisionNote: 'OK', expectedVersion: '0' }, { decision: 'approved', decisionNote: 'OK', expectedVersion: 0, confirmRestrictedPair: 'true' }]) {
      assert.equal((await call(s, 'PATCH', invalid, `/${ids.request}`)).status, 400);
    }
    assert.equal((await decide(s, { expectedVersion: 9 })).status, 409);
    s.removals[0].student = ids.other; assert.equal((await decide(s)).status, 404);
    assert.equal((await call(s, 'GET', undefined, '?force=true')).status, 400);
  });
});
