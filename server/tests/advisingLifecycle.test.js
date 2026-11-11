import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { Schedule } from '../src/models/Schedule.js';
import { signSessionToken } from '../src/services/session.service.js';
import { advisingLifecycleFixture, ids } from './helpers/advisingLifecycleFixture.js';

test('Stories 80–82: advising schedule review, processing and reopening (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'advising-lifecycle-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });

  async function request(state, action, { body, method = 'POST', studentId = ids.student, authenticated = true, query = '' } = {}) {
    const response = await fetch(`${base}/api/students/advising/${studentId}/schedule-draft/${action}${query}`, {
      method, headers: { 'Content-Type': 'application/json',
        ...(authenticated && { Cookie: `session=${signSessionToken(state.actor._id)}` }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? { expectedVersion: state.schedule?.__v ?? 0 }),
    });
    return { status: response.status, ...await response.json() };
  }
  async function studentView(state) {
    const previousActor = state.actor;
    state.actor = { _id: ids.student, role: 'student', isActive: true };
    try {
      const response = await fetch(`${base}/api/schedules/me`, { headers: { Cookie: `session=${signSessionToken(ids.student)}` } });
      assert.equal(response.status, 200);
      return (await response.json()).data;
    } finally { state.actor = previousActor; }
  }
  const scoped = (fields = {}) => ({ student: ids.student, term: ids.term, ...fields });

  await t.test('#80 complete valid draft becomes read-only and visible to its student', async (t) => {
    const s = advisingLifecycleFixture(t); const seats = structuredClone(s.offerings);
    assert.equal((await studentView(s)).available, false);
    const result = await request(s, 'ready-for-review');
    assert.equal(result.status, 200, JSON.stringify(result));
    assert.equal(result.data.workflowStatus, 'Ready for Student Review');
    assert.equal(result.data.schedule.version, 1); assert.ok(result.data.schedule.readyForReviewAt);
    assert.equal(s.schedule.readyForReviewBy, ids.advisor);
    const view = await studentView(s);
    assert.equal(view.available, true); assert.equal(view.canExport, false); assert.equal(view.canRequestSlotChange, true);
    assert.deepEqual(s.offerings, seats); assert.equal(s.activities.length, 0);
    const edit = await request(s, `courses/${ids.course}/slots/lab`, { method: 'DELETE' });
    assert.equal(edit.status, 409); assert.match(edit.error.message, /editable draft/);
  });

  await t.test('#80 and #81 rerun validation rather than trusting a previous successful check', async (t) => {
    const s = advisingLifecycleFixture(t);
    assert.equal((await request(s, 'validation', { method: 'GET' })).data.blockingCount, 0);
    s.schedule.entries[0].labSlot = undefined;
    for (const action of ['ready-for-review', 'process']) {
      const result = await request(s, action);
      assert.equal(result.status, 409); assert.match(result.error.details.join(' '), /lab group assigned/);
    }
    assert.equal(s.writes.length, 0);
  });

  const invalidCases = [
    ['an empty schedule', (s) => { s.schedule.entries = []; }, /no courses/],
    ['a missing mandatory course', (s) => { s.records.push(scoped({ course: ids.other, status: 'failed' }));
      s.offerings.push({ ...structuredClone(s.offerings[0]), _id: ids.other, course: { ...s.offerings[0].course, _id: ids.other, code: 'MATH 501' } }); }, /Mandatory course MATH 501/],
    ['a missing lecture', (s) => { delete s.schedule.entries[0].lectureSlot; }, /lecture/],
    ['a missing tutorial', (s) => { delete s.schedule.entries[0].tutorialSlot; }, /tutorial/],
    ['the wrong component type', (s) => { s.schedule.entries[0].labSlot = ids.lecture; }, /lab/],
    ['a group without sessions', (s) => { s.offerings[0].slots[2].sessions = []; }, /no sessions/],
    ['an offering without groups', (s) => { Object.assign(s.offerings[0].course, { lectureHours: 0, tutorialHours: 0, labHours: 0 });
      s.offerings[0].slots = []; }, /no schedulable groups/],
    ['an unpublished offering', (s) => { s.offerings[0].isPublished = false; }, /not published/],
    ['a missing offering', (s) => { s.offerings = []; }, /no longer has a course offering/],
    ['an unmet prerequisite', (s) => { s.offerings[0].course.prerequisites = [{ _id: ids.other, code: 'CSEN 301' }]; }, /CSEN 301/],
    ['overlapping groups', (s) => { s.offerings[0].slots[2].sessions = structuredClone(s.offerings[0].slots[0].sessions); }, /overlaps/],
    ['over-capacity groups', (s) => { s.offerings[0].slots[0].assignedCount = 21; }, /over capacity/],
    ['excess credit hours', (s) => { s.offerings[0].course.creditHours = 31; }, /only 30 are allowed/],
    ['an unapproved extra-hours course', (s) => { s.schedule.entries[0].extraHoursRequest = ids.request; }, /active, settled extra-hours approval/],
  ];
  for (const [label, mutate, message] of invalidCases) {
    await t.test(`#80 and #81 reject ${label}`, async (t) => {
      const s = advisingLifecycleFixture(t); mutate(s);
      for (const action of ['ready-for-review', 'process']) {
        const result = await request(s, action);
        assert.equal(result.status, 409, JSON.stringify(result)); assert.match(result.error.details.join(' '), message);
      }
      assert.equal(s.writes.length, 0); assert.equal(s.activities.length, 0);
    });
  }

  await t.test('#80 nonblocking warnings do not prevent readiness', async (t) => {
    const s = advisingLifecycleFixture(t); s.records.push(scoped({ course: ids.other, status: 'unattended' }));
    assert.equal((await request(s, 'ready-for-review')).status, 200);
  });

  await t.test('#81 processes a valid schedule, records the actor and enables final download', async (t) => {
    const s = advisingLifecycleFixture(t); const seats = structuredClone(s.offerings);
    await request(s, 'ready-for-review');
    const result = await request(s, 'process');
    assert.equal(result.status, 200, JSON.stringify(result)); assert.equal(result.data.workflowStatus, 'Processed');
    assert.equal(s.schedule.processedBy, ids.advisor); assert.ok(s.schedule.processedAt);
    assert.equal(s.activities[0].action, 'processed'); assert.equal(s.activities[0].performedBy, ids.advisor);
    assert.equal(s.activities[0].scheduleVersion, 1);
    const view = await studentView(s);
    assert.equal(view.available, true); assert.equal(view.canExport, true); assert.equal(view.canRequestSlotChange, false);
    assert.deepEqual(s.offerings, seats);
    assert.equal((await request(s, 'process')).status, 409); assert.equal(s.activities.length, 1);
    assert.equal((await request(s, 'ready-for-review')).status, 409);
  });

  await t.test('#81 may process a valid draft directly', async (t) => {
    const s = advisingLifecycleFixture(t);
    assert.equal((await request(s, 'process')).status, 200);
  });

  const processingCases = [
    ['Pending slot changes', (s) => s.slotRequests.push(scoped({ status: 'pending' })), /Pending slot-change/],
    ['a mandatory-removal decision', (s) => s.removals.push(scoped({ course: ids.other, decision: null })), /mandatory-course removal/],
    ['an extra-hours decision', (s) => s.extras.push(scoped({ decision: null })), /extra-hours request/],
    ['the payment choice', (s) => s.extras.push(scoped({ decision: 'approved', settlementOption: null })), /choose how to settle/],
    ['unconfirmed settlement', (s) => s.extras.push(scoped({ decision: 'approved', settlementOption: 'payNow', activatedAt: null })), /Complete payment/],
  ];
  for (const [label, mutate, message] of processingCases) {
    await t.test(`#81 blocks processing while awaiting ${label}, but permits review`, async (t) => {
      const s = advisingLifecycleFixture(t); mutate(s);
      const check = await request(s, 'validation', { method: 'GET' });
      assert.match(check.data.processingBlockers.map((item) => item.message).join(' '), message);
      assert.equal((await request(s, 'ready-for-review')).status, 200);
      const result = await request(s, 'process');
      assert.equal(result.status, 409); assert.match(result.error.details.join(' '), message);
      assert.equal(s.schedule.processedAt, null); assert.equal(s.activities.length, 0);
    });
  }

  await t.test('#81 resolved, withdrawn, cancelled and other-term requests do not block', async (t) => {
    const s = advisingLifecycleFixture(t);
    s.slotRequests.push(...['approved', 'rejected', 'withdrawn'].map((status) => scoped({ status })),
      scoped({ term: ids.other, status: 'pending' }), scoped({ student: ids.other, status: 'pending' }));
    s.removals.push(scoped({ decision: 'rejected' }), scoped({ term: ids.other, decision: null }));
    s.extras.push(scoped({ decision: 'rejected' }), scoped({ decision: null, withdrawnAt: new Date() }),
      scoped({ decision: 'approved', cancelledAt: new Date() }), scoped({ decision: 'approved', revokedAt: new Date() }),
      scoped({ decision: 'approved', settlementOption: 'deferred', activatedAt: new Date(), totalHours: 3 }),
      scoped({ term: ids.other, decision: null }));
    assert.equal((await request(s, 'process')).status, 200);
  });

  await t.test('#82 requires a reason and hides the reopened schedule until it is ready again', async (t) => {
    const s = advisingLifecycleFixture(t); const seats = structuredClone(s.offerings);
    await request(s, 'process');
    const result = await request(s, 'reopen', { body: { expectedVersion: 1, reason: '  Correct the lab group.  ' } });
    assert.equal(result.status, 200, JSON.stringify(result)); assert.equal(result.data.workflowStatus, 'Draft');
    assert.equal(s.schedule.processedAt, null); assert.equal(s.schedule.processedBy, null);
    assert.equal(s.schedule.readyForReviewAt, null); assert.equal(s.schedule.readyForReviewBy, null);
    assert.equal(s.activities[1].reopenReason, 'Correct the lab group.'); assert.equal(s.activities[1].scheduleVersion, 1);
    const hidden = await studentView(s);
    assert.equal(hidden.available, false); assert.equal(hidden.schedule, null);
    assert.equal(hidden.canExport, false); assert.equal(hidden.canRequestSlotChange, false);
    delete s.schedule.entries[0].labSlot;
    assert.equal((await request(s, 'ready-for-review')).status, 409);
    s.schedule.entries[0].labSlot = ids.lab;
    assert.equal((await request(s, 'ready-for-review')).status, 200);
    assert.equal((await studentView(s)).available, true);
    assert.equal((await request(s, 'process')).status, 200);
    assert.equal(s.activities[2].scheduleVersion, 2); assert.deepEqual(s.offerings, seats);
  });

  await t.test('#82 reopens an existing processed schedule without inventing historical activity', async (t) => {
    const s = advisingLifecycleFixture(t); s.schedule.processedAt = new Date('2026-10-01');
    const result = await request(s, 'reopen', { body: { expectedVersion: 0, reason: 'Correct timetable.' } });
    assert.equal(result.status, 200); assert.equal(s.activities.length, 1);
    assert.equal(s.activities[0].action, 'reopened'); assert.equal(s.activities[0].scheduleVersion, 1);
    await request(s, 'process'); assert.equal(s.activities[1].scheduleVersion, 2);
  });

  await t.test('all transitions roll back if activity cannot be recorded', async (t) => {
    t.mock.method(console, 'error', () => {});
    for (const action of ['process', 'reopen']) {
      const s = advisingLifecycleFixture(t);
      if (action === 'reopen') s.schedule.processedAt = new Date();
      const original = structuredClone(s.schedule); s.activityFailure = true;
      const result = await request(s, action, { body: { expectedVersion: 0, ...(action === 'reopen' && { reason: 'Fix group.' }) } });
      assert.equal(result.status, 500); assert.deepEqual(s.schedule, original); assert.equal(s.activities.length, 0);
      assert.equal(s.endedSessions, 1);
    }
  });

  await t.test('reopening a draft or ready schedule is rejected', async (t) => {
    const s = advisingLifecycleFixture(t);
    assert.equal((await request(s, 'reopen', { body: { expectedVersion: 0, reason: 'Fix group.' } })).status, 409);
    await request(s, 'ready-for-review');
    assert.equal((await request(s, 'reopen', { body: { expectedVersion: 1, reason: 'Fix group.' } })).status, 409);
    assert.equal((await request(s, 'ready-for-review')).status, 409);
  });

  await t.test('stale edits, racing transitions and duplicate processing cannot overwrite a schedule', async (t) => {
    const s = advisingLifecycleFixture(t);
    assert.equal((await request(s, 'process', { body: { expectedVersion: 9 } })).status, 409);
    s.concurrent = true; assert.equal((await request(s, 'ready-for-review')).status, 409);
    assert.equal(s.writes.length, 0); s.concurrent = false;
    const results = await Promise.all([request(s, 'process', { body: { expectedVersion: 0 } }), request(s, 'process', { body: { expectedVersion: 0 } })]);
    assert.deepEqual(results.map((item) => item.status).sort(), [200, 409]); assert.equal(s.activities.length, 1);
  });

  await t.test('only assigned Advisors and Coordinators can act on an advising schedule', async (t) => {
    const s = advisingLifecycleFixture(t); s.assigned = false;
    for (const action of ['ready-for-review', 'process', 'reopen']) {
      assert.equal((await request(s, action, { body: { expectedVersion: 0, ...(action === 'reopen' && { reason: 'Fix group.' }) } })).status, 403);
    }
    s.actor.role = 'coordinator';
    assert.equal((await request(s, 'ready-for-review')).status, 200);
    assert.equal((await request(s, 'process')).status, 200);
    assert.equal(s.activities[0].performedByRole, 'coordinator');
    assert.equal((await request(s, 'reopen', { body: { expectedVersion: 2, reason: 'Correct groups.' } })).status, 200);
  });

  await t.test('rejects students, Administrators, inactive accounts, unauthenticated users and normal students', async (t) => {
    const s = advisingLifecycleFixture(t);
    for (const role of ['student', 'admin']) {
      s.actor.role = role;
      for (const action of ['ready-for-review', 'process', 'reopen']) assert.equal((await request(s, action)).status, 403);
    }
    s.actor.role = 'advisor'; s.actor.isActive = false;
    assert.equal((await request(s, 'process')).status, 401); s.actor.isActive = true;
    assert.equal((await request(s, 'process', { authenticated: false })).status, 401);
    s.profile.studentType = 'normal'; assert.equal((await request(s, 'process')).status, 404);
    assert.equal(s.writes.length, 0);
  });

  await t.test('validates request bodies and IDs before any schedule write', async (t) => {
    const s = advisingLifecycleFixture(t);
    for (const action of ['ready-for-review', 'process', 'reopen']) {
      for (const body of [{}, [], { expectedVersion: -1 }, { expectedVersion: '0' }, { expectedVersion: 0, role: 'coordinator' }]) {
        assert.equal((await request(s, action, { body })).status, 400);
      }
    }
    for (const reason of [null, '', '   ', 42, 'a'.repeat(501)]) {
      assert.equal((await request(s, 'reopen', { body: { expectedVersion: 0, reason } })).status, 400);
    }
    assert.equal((await request(s, 'process', { studentId: 'invalid' })).status, 400);
    assert.equal((await request(s, 'process', { query: '?force=true' })).status, 400);
    assert.equal(Schedule.findOneAndUpdate.mock.callCount(), 0);
  });

  await t.test('missing schedules or terms give actionable conflicts', async (t) => {
    const s = advisingLifecycleFixture(t); s.schedule = null;
    assert.equal((await request(s, 'process')).status, 409);
    s.term = null; assert.equal((await request(s, 'process')).status, 409);
  });

  await t.test('slot-change eligibility closes at the advising deadline', async (t) => {
    const s = advisingLifecycleFixture(t); await request(s, 'ready-for-review');
    s.term.advisingDeadline = new Date(Date.now() - 1).toISOString();
    assert.equal((await studentView(s)).canRequestSlotChange, false);
    assert.equal((await request(s, 'process')).status, 200);
  });
});
