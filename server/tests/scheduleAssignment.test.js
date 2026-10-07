import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { assignmentFixture, existingAssignment } from './helpers/assignmentFixture.js';

const body = () => ({ term: ids.term, template: ids.template, expectedScheduleVersion: null, expectedTemplateVersion: 0 });
const persisted = (s) => structuredClone({ profile: s.profile, templates: s.templates, offerings: s.offerings, schedule: s.schedule });

test('User story 30 assignments (isolated transactional database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-group-assignment-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/schedules/students/${ids.user}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });
  async function request({ method = 'PUT', input = body(), path = '/group', authenticated = true } = {}) {
    const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json',
      ...(authenticated ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}) },
    ...(method === 'PUT' ? { body: JSON.stringify(input) } : {}) });
    return { status: response.status, ...await response.json() };
  }

  await t.test('shows matching published groups, weekly preview and current term', async (t) => {
    const s = assignmentFixture(t); s.templates.push({ ...s.templates[0], _id: ids.other, isPublished: false });
    const r = await request({ method: 'GET', path: '/group-options' });
    assert.equal(r.status, 200); assert.equal(r.data.templates.length, 1); assert.equal(r.data.term, ids.term);
    assert.equal(r.data.templates[0].offerings[0].course.code, 'CSEN 102'); assert.equal(r.data.templates[0].assignmentError, '');
    assert.equal(r.data.currentAssignment, null); assert.equal(s.transactions, 0);
  });
  await t.test('empty terms and groups have usable empty results', async (t) => {
    const s = assignmentFixture(t); s.templates = [];
    assert.deepEqual((await request({ method: 'GET', path: '/group-options' })).data.templates, []);
    s.terms = [];
    assert.equal((await request({ method: 'GET', path: '/group-options' })).data.term, null);
  });
  await t.test('creates processed snapshot, reserves each slot once and updates study group', async (t) => {
    const s = assignmentFixture(t); const r = await request();
    assert.equal(r.status, 200); assert.equal(s.transactions, 1); assert.equal(s.profile.studyGroup, 3);
    assert.deepEqual(s.schedule.entries, s.templates[0].entries); assert.ok(s.schedule.processedAt);
    assert.equal(s.schedule.processedBy, ids.user); assert.equal(s.schedule.lastUpdatedBy, ids.user);
    assert.equal(s.schedule.readyForReviewAt, null); assert.equal(s.schedule.student, ids.user);
    assert.equal(s.schedule.template, ids.template); assert.equal(s.templates[0].__v, 1);
    assert.deepEqual(s.offerings[0].slots.map((slot) => slot.assignedCount), [1, 1]);
    for (const write of s.seatWrites) assert.deepEqual(write.filter.slots.$elemMatch.assignedCount, { $lt: 20 });
    s.templates[0].entries = []; assert.equal(s.schedule.entries.length, 1);
  });
  await t.test('reassignment releases removed seats and retains shared full seats', async (t) => {
    const s = assignmentFixture(t); existingAssignment(s);
    s.offerings[0].slots[0].assignedCount = 20;
    const newSlot = structuredClone(s.offerings[0].slots[1]); newSlot._id = ids.other; newSlot.assignedCount = 0;
    newSlot.groupNumber = 2; s.offerings[0].slots.push(newSlot);
    s.templates.push({ ...structuredClone(s.templates[0]), _id: ids.other, groupNumber: 4,
      entries: [{ ...s.templates[0].entries[0], tutorialSlot: ids.other }] });
    const r = await request({ input: { ...body(), template: ids.other, expectedScheduleVersion: 0 } });
    assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(s.profile.studyGroup, 4);
    assert.deepEqual(s.offerings[0].slots.map((slot) => slot.assignedCount), [20, 0, 1]);
    assert.equal(s.seatWrites.length, 2); assert.equal(s.schedule.__v, 1); assert.equal(s.schedule.template, ids.other);
  });
  await t.test('reapplying the same group does not double-count seats', async (t) => {
    const s = assignmentFixture(t); existingAssignment(s); s.offerings[0].slots[0].assignedCount = 20;
    const preview = await request({ method: 'GET', path: '/group-options' });
    assert.equal(preview.data.templates[0].assignmentError, '');
    assert.equal((await request({ input: { ...body(), expectedScheduleVersion: 0 } })).status, 200);
    assert.equal(s.seatWrites.length, 0); assert.equal(s.offerings[0].slots[0].assignedCount, 20);
  });
  await t.test('rolls back released and reserved seats if destination fills during reassignment', async (t) => {
    const s = assignmentFixture(t); existingAssignment(s);
    const slot = structuredClone(s.offerings[0].slots[1]); slot._id = ids.other; slot.assignedCount = 20;
    s.offerings[0].slots.push(slot); s.templates[0].entries[0].tutorialSlot = ids.other;
    const before = persisted(s); const r = await request({ input: { ...body(), expectedScheduleVersion: 0 } });
    assert.equal(r.status, 409); assert.deepEqual(persisted(s), before);
    assert.equal(s.seatWrites[0].update.$inc['slots.$.assignedCount'], -1);
  });
  for (const [label, mutate, status] of [
    ['advising student', (s) => { s.profile.studentType = 'advising'; }, 400],
    ['inactive student', (s) => { s.student.isActive = false; }, 409],
    ['inactive enrollment', (s) => { s.profile.enrollmentStatus = 'inactive'; }, 409],
    ['missing student', (s) => { s.student = null; }, 404],
    ['unpublished template', (s) => { s.templates[0].isPublished = false; }, 409],
    ['missing template', (s) => { s.templates = []; }, 404],
    ['wrong major', (s) => { s.templates[0].major = 'DMET'; }, 400],
    ['wrong semester', (s) => { s.templates[0].semester = 2; }, 400],
    ['wrong term', (s) => { s.templates[0].term = ids.other; }, 400],
    ['missing term', (s) => { s.termExists = false; }, 404],
    ['empty template', (s) => { s.templates[0].entries = []; }, 400],
    ['deleted offering', (s) => { s.offerings = []; }, 400],
    ['unpublished offering', (s) => { s.offerings[0].isPublished = false; }, 400],
    ['ineligible offering', (s) => { s.offerings[0].eligibleGroups[0].major = 'DMET'; }, 400],
    ['missing required slot', (s) => { s.templates[0].entries[0].tutorialSlot = undefined; }, 400],
    ['clashing meetings', (s) => { s.offerings[0].slots[1].sessions[0].startMinute = 500; }, 409],
    ['stale template', (s) => { s.templates[0].__v = 1; }, 409],
    ['stale assignment', (s) => { existingAssignment(s); }, 409],
    ['template locking race', (s) => { s.templateRace = true; }, 409],
    ['last seat race', (s) => { s.seatRace = true; }, 409],
    ['schedule duplicate race', (s) => { s.scheduleFailure = Object.assign(new Error('duplicate'), { code: 11000 }); }, 409],
    ['late profile failure', (s) => { s.profileFailure = true; }, 500],
  ]) await t.test(`rejects ${label} and preserves all persisted state`, async (t) => {
    const s = assignmentFixture(t); mutate(s); const before = persisted(s);
    assert.equal((await request()).status, status); assert.deepEqual(persisted(s), before);
  });
  await t.test('competing first assignments cannot overwrite the first saved schedule', async (t) => {
    const s = assignmentFixture(t);
    const results = await Promise.all([request(), request()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.deepEqual(s.offerings[0].slots.map((slot) => slot.assignedCount), [1, 1]);
  });
  await t.test('full groups are flagged in preview', async (t) => {
    const s = assignmentFixture(t); s.offerings[0].slots[0].assignedCount = 20;
    const r = await request({ method: 'GET', path: '/group-options' });
    assert.match(r.data.templates[0].assignmentError, /full/);
  });
  for (const method of ['GET', 'PUT']) {
    const path = method === 'GET' ? '/group-options' : '/group';
    await t.test(`${method} requires a session`, async () => assert.equal((await request({ method, path, authenticated: false })).status, 401));
    for (const role of ['admin', 'advisor', 'student']) await t.test(`${method} rejects ${role}`, async (t) => {
      const s = assignmentFixture(t); s.role = role;
      assert.equal((await request({ method, path })).status, 403); assert.equal(s.transactions, 0);
    });
  }
  for (const [label, mutate] of [
    ['missing schedule version', (b) => { delete b.expectedScheduleVersion; }],
    ['missing template version', (b) => { delete b.expectedTemplateVersion; }],
    ['negative version', (b) => { b.expectedTemplateVersion = -1; }],
    ['fractional version', (b) => { b.expectedScheduleVersion = 1.5; }],
    ['invalid term', (b) => { b.term = 'bad'; }],
    ['invalid template', (b) => { b.template = { $ne: null }; }],
    ['ownership injection', (b) => { b.student = ids.other; }],
  ]) await t.test(`validates ${label} before transactions`, async (t) => {
    const s = assignmentFixture(t); const input = body(); mutate(input);
    assert.equal((await request({ input })).status, 400); assert.equal(s.transactions, 0);
  });
  await t.test('validates option filters and term existence', async (t) => {
    assignmentFixture(t);
    for (const path of ['/group-options?term=bad', '/group-options?major=CS']) assert.equal((await request({ method: 'GET', path })).status, 400);
    assert.equal((await request({ method: 'GET', path: `/group-options?term=${ids.other}` })).status, 404);
  });
});
