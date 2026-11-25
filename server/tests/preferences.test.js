import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { preferenceFixture } from './helpers/preferenceFixture.js';

function body() {
  return { term: ids.term, expectedVersion: null, note: '  Please consider my commute.  ', items: [
    { kind: 'preferredDay', day: 'saturday' }, { kind: 'avoidedDay', day: 'thursday' }, { kind: 'dayOff', day: 'sunday' },
    { kind: 'preferredTimeRange', startMinute: 540, endMinute: 720 },
    { kind: 'avoidedTimeRange', day: 'monday', startMinute: 960, endMinute: 1080 },
    { kind: 'preferredGroup', course: ids.course, groupNumber: 1 },
  ] };
}

test('User story 57 own preferences (isolated database mocks)', async (t) => {
  const oldSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-preferences-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  });
  async function request({ method = 'PUT', input = body(), query = '', authenticated = true } = {}) {
    const response = await fetch(`${origin}/api/preferences/me${query}`, { method,
      headers: { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: `session=${signSessionToken(ids.user)}` } : {}) },
      ...(method === 'PUT' ? { body: JSON.stringify(input) } : {}) });
    return { status: response.status, ...await response.json() };
  }
  await t.test('reads metadata, deadline and published groups without requiring a schedule', async (t) => {
    const s = preferenceFixture(t);
    const r = await request({ method: 'GET' }); assert.equal(r.status, 200);
    assert.equal(r.data.preference, null); assert.equal(r.data.canEdit, true); assert.equal(r.data.kinds.length, 6);
    assert.equal(r.data.term._id, ids.term); assert.deepEqual(r.data.offerings[0].groups, [1, 2]);
    assert.deepEqual(s.profileQuery, { user: ids.user }); assert.deepEqual(s.readQuery, { student: ids.user, term: ids.term });
    assert.equal(s.writes.length, 0);
  });
  await t.test('submits all six kinds in priority order, trims note and does not change offerings', async (t) => {
    const s = preferenceFixture(t); const before = structuredClone(s.offerings); const r = await request();
    assert.equal(r.status, 200); assert.equal(r.data.student, ids.user); assert.equal(r.data.term, ids.term);
    assert.deepEqual(r.data.items, body().items); assert.equal(r.data.note, 'Please consider my commute.');
    assert.deepEqual(s.offerings, before); assert.equal(s.writes.length, 1); assert.equal(r.data.__v, 0);
  });
  await t.test('updates priorities, removes preferences, clears note and advances version', async (t) => {
    const s = preferenceFixture(t); await request();
    const input = { ...body(), items: [body().items[5], body().items[0]], note: '', expectedVersion: 0 };
    const r = await request({ input }); assert.equal(r.status, 200); assert.deepEqual(r.data.items, input.items);
    assert.equal(r.data.note, ''); assert.equal(r.data.__v, 1);
    assert.deepEqual(s.updateOptions, { new: true, runValidators: true });
    assert.deepEqual(s.updateQuery, { student: ids.user, term: ids.term, $or: [{ __v: 0 }, { __v: { $exists: false } }] });
    const saved = await request({ method: 'GET' }); assert.deepEqual(saved.data.preference.items, input.items);
    assert.ok(saved.data.preference.updatedAt);
  });
  await t.test('allows note-only preferences, no preferences and full-day ranges', async (t) => {
    preferenceFixture(t);
    assert.equal((await request({ input: { ...body(), items: [] } })).status, 200);
    assert.equal((await request({ input: { ...body(), items: [{ kind: 'preferredTimeRange', startMinute: 0, endMinute: 1440 }], expectedVersion: 0 } })).status, 200);
    assert.equal((await request({ input: { ...body(), items: [], note: '', expectedVersion: 1 } })).status, 200);
  });
  await t.test('keeps soft conflicting requests in priority order', async (t) => {
    preferenceFixture(t);
    const items = [{ kind: 'preferredDay', day: 'monday' }, { kind: 'dayOff', day: 'monday' }];
    assert.deepEqual((await request({ input: { ...body(), items } })).data.items, items);
  });
  await t.test('stale update and duplicate first submit do not overwrite saved preferences', async (t) => {
    const s = preferenceFixture(t); await request(); const before = structuredClone(s.preference);
    assert.equal((await request()).status, 409);
    assert.equal((await request({ input: { ...body(), expectedVersion: 2 } })).status, 409);
    assert.deepEqual(s.preference, before); assert.equal(s.writes.length, 1);
  });
  await t.test('deadline boundary and late validation reject writes but permit reading', async (t) => {
    const s = preferenceFixture(t);
    const deadline = s.terms[0].advisingDeadline;
    t.mock.timers.enable({ apis: ['Date'], now: deadline.getTime() - 1 });
    assert.equal((await request()).status, 200);
    t.mock.timers.tick(1);
    assert.equal((await request({ input: { ...body(), expectedVersion: 0 } })).status, 409);
    const r = await request({ method: 'GET' }); assert.equal(r.status, 200); assert.equal(r.data.canEdit, false);
    assert.equal(r.data.preference.items.length, 6); assert.equal(s.writes.length, 1);
    t.mock.timers.setTime(deadline.getTime() - 1); s.afterOfferingsRead = () => t.mock.timers.tick(2);
    assert.equal((await request({ input: { ...body(), expectedVersion: 0 } })).status, 409); assert.equal(s.writes.length, 1);
  });
  await t.test('closed first submission is rejected', async (t) => {
    const s = preferenceFixture(t); s.terms[0].advisingDeadline = new Date('2020-01-01');
    assert.equal((await request()).status, 409); assert.equal(s.writes.length, 0);
  });
  await t.test('no configured terms and no published offerings return empty states', async (t) => {
    const s = preferenceFixture(t); s.offerings = [];
    assert.deepEqual((await request({ method: 'GET' })).data.offerings, []);
    s.terms = []; const r = await request({ method: 'GET' });
    assert.equal(r.status, 200); assert.equal(r.data.term, null); assert.equal(r.data.canEdit, false);
  });
  for (const method of ['GET', 'PUT']) {
    await t.test(`${method} requires authentication`, async () => assert.equal((await request({ method, authenticated: false })).status, 401));
    for (const role of ['admin', 'coordinator', 'advisor']) await t.test(`${method} rejects ${role}`, async (t) => {
      const s = preferenceFixture(t); s.role = role;
      assert.equal((await request({ method })).status, 403); assert.equal(s.writes.length, 0);
    });
    await t.test(`${method} rejects normal students`, async (t) => {
      const s = preferenceFixture(t); s.profile.studentType = 'normal'; assert.equal((await request({ method })).status, 403);
    });
  }
  await t.test('deactivated account and missing student profile are rejected', async (t) => {
    const s = preferenceFixture(t); s.active = false; assert.equal((await request()).status, 401);
    s.active = true; s.profile = null; assert.equal((await request()).status, 404);
  });
  for (const [label, mutate] of [
    ['unknown kind', (b) => { b.items[0].kind = 'anything'; }],
    ['invalid day', (b) => { b.items[0].day = 'friday'; }],
    ['missing day', (b) => { delete b.items[0].day; }],
    ['reversed times', (b) => { b.items[3].endMinute = 100; }],
    ['fractional minutes', (b) => { b.items[3].startMinute = 10.5; }],
    ['minutes beyond day', (b) => { b.items[3].endMinute = 1441; }],
    ['negative minutes', (b) => { b.items[3].startMinute = -1; }],
    ['string minutes', (b) => { b.items[3].startMinute = '540'; }],
    ['irrelevant fields', (b) => { b.items[0].groupNumber = 1; }],
    ['invalid course', (b) => { b.items[5].course = { $ne: null }; }],
    ['invalid group', (b) => { b.items[5].groupNumber = 0; }],
    ['fractional group', (b) => { b.items[5].groupNumber = 1.5; }],
    ['duplicate preferences', (b) => { b.items.push({ ...b.items[0] }); }],
    ['long note', (b) => { b.note = 'a'.repeat(1001); }],
    ['non-text note', (b) => { b.note = { text: 'x' }; }],
    ['ownership injection', (b) => { b.student = ids.other; }],
    ['version omitted', (b) => { delete b.expectedVersion; }],
    ['negative version', (b) => { b.expectedVersion = -1; }],
    ['invalid term', (b) => { b.term = 'bad'; }],
    ['invalid items', (b) => { b.items = null; }],
    ['null item', (b) => { b.items[0] = null; }],
  ]) await t.test(`validates ${label}`, async (t) => {
    const s = preferenceFixture(t); const input = body(); mutate(input);
    assert.equal((await request({ input })).status, 400); assert.equal(s.writes.length, 0);
  });
  for (const [label, mutate] of [
    ['unpublished course', (s) => { s.offerings[0].isPublished = false; }],
    ['wrong major course', (s) => { s.offerings[0].eligibleGroups[0].major = 'DMET'; }],
    ['missing course', (s) => { s.offerings[0].course = null; }],
    ['missing group', (s) => { s.offerings[0].slots = []; }],
  ]) await t.test(`rejects ${label} without writing`, async (t) => {
    const s = preferenceFixture(t); mutate(s); assert.equal((await request()).status, 400); assert.equal(s.writes.length, 0);
  });
  await t.test('rejects a term override and stale saves without writing', async (t) => {
    const s = preferenceFixture(t);
    for (const query of ['?student=someone-else', `?term=${ids.term}`]) {
      assert.equal((await request({ method: 'GET', query })).status, 400);
    }
    s.terms.push({ ...s.terms[0], _id: ids.other, termStartDate: new Date(Date.now() + 86_400_000) });
    assert.equal((await request({ method: 'GET' })).data.term._id, ids.term);
    assert.equal((await request({ input: { ...body(), term: ids.other } })).status, 409);
    assert.equal(s.writes.length, 0);
  });
  await t.test('past and future terms do not substitute for an active term', async (t) => {
    const s = preferenceFixture(t);
    const now = Date.now();
    s.terms = [
      { ...s.terms[0], termStartDate: new Date(now - 2 * 86_400_000), termEndDate: new Date(now - 86_400_000) },
      { ...s.terms[0], _id: ids.other, termStartDate: new Date(now + 86_400_000), termEndDate: new Date(now + 3 * 86_400_000) },
    ];
    const result = await request({ method: 'GET' });
    assert.equal(result.status, 200);
    assert.equal(result.data.term, null);
    assert.equal(result.data.canEdit, false);
    assert.equal((await request()).status, 409);
    assert.equal(s.writes.length, 0);
  });
  await t.test('login immediately includes the student profile needed for preferences navigation', async (t) => {
    const s = preferenceFixture(t); s.passwordHash = await bcrypt.hash('IsolatedTestPassword123!', 4);
    const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'omar@student.guc.edu.eg', password: 'IsolatedTestPassword123!' }) });
    const json = await response.json(); assert.equal(response.status, 200, JSON.stringify(json));
    assert.equal(json.data.user.profile.studentType, 'advising'); assert.equal(json.data.user.id, ids.user);
    assert.equal(json.data.user.passwordHash, undefined);
  });
});
