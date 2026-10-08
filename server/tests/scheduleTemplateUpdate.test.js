import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids, payload, fixture } from './helpers/templateFixture.js';

const updateBody = () => ({ ...payload(), expectedVersion: 0, isPublished: true });

test('User story 29 list, detail and update routes (isolated database mocks)', async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'local-test-secret-for-template-update-tests';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/schedule-templates`;
  const cookie = `session=${signSessionToken(ids.user)}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  });
  async function request({ path = `/${ids.template}`, method = 'PUT', body = updateBody(), authenticated = true } = {}) {
    const response = await fetch(`${base}${path}`, { method,
      headers: { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: cookie } : {}) },
      ...(method === 'PUT' ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, ...await response.json() };
  }

  await t.test('lists templates with populated term, course count and combined filters', async (t) => {
    const state = fixture(t);
    const result = await request({ method: 'GET', path: `?term=${ids.term}&major=CS&semester=1&groupNumber=3` });
    assert.equal(result.status, 200); assert.equal(result.data.length, 1);
    assert.equal(result.data[0].term.academicYear, '2026/2027');
    assert.equal(result.data[0].courseCount, 1); assert.equal(result.data[0].entries, undefined);
    assert.deepEqual(state.listFilters, { term: ids.term, major: 'CS', semester: 1, groupNumber: 3 });
    assert.deepEqual((await request({ method: 'GET', path: '?major=DMET' })).data, []);
  });

  await t.test('loads saved selections, available groups and assignment status', async (t) => {
    const state = fixture(t); state.assigned = true;
    const result = await request({ method: 'GET' });
    assert.equal(result.status, 200); assert.deepEqual(result.data.template.entries, payload().entries);
    assert.equal(result.data.options.offerings[0].isAvailable, true);
    assert.equal(result.data.hasAssignedSchedules, true);
  });

  await t.test('keeps unavailable or deleted offerings visible for explicit removal', async (t) => {
    const state = fixture(t); state.offerings[0].isPublished = false;
    let result = await request({ method: 'GET' });
    assert.equal(result.data.options.offerings[0].isAvailable, false);
    assert.equal(result.data.options.offerings[0].course.code, 'CSEN 102');
    state.offerings = [];
    result = await request({ method: 'GET' });
    assert.equal(result.status, 200);
    assert.equal(result.data.options.offerings[0]._id, ids.offering);
    assert.equal(result.data.options.offerings[0].course.code, 'Unavailable course');
  });

  await t.test('updates, publishes, increments version and leaves seat counts untouched', async (t) => {
    const state = fixture(t); const before = structuredClone(state.offerings);
    const body = updateBody(); body.groupNumber = 4;
    const result = await request({ body });
    assert.equal(result.status, 200); assert.equal(result.data.groupNumber, 4);
    assert.equal(result.data.__v, 1); assert.equal(result.data.isPublished, true);
    assert.equal(state.updates.length, 1); assert.deepEqual(state.offerings, before);
    assert.deepEqual(state.atomicQuery, { _id: ids.template, $or: [{ __v: 0 }, { __v: { $exists: false } }] });
    assert.deepEqual(state.atomicOptions, { new: true, runValidators: true });
    const detail = await request({ method: 'GET' }); assert.equal(detail.data.template.groupNumber, 4);
  });

  await t.test('preserves publication when omitted and permits unpublishing unassigned groups', async (t) => {
    const state = fixture(t); state.template.isPublished = true;
    const body = updateBody(); delete body.isPublished;
    assert.equal((await request({ body })).data.isPublished, true);
    body.expectedVersion = 1; body.isPublished = false;
    assert.equal((await request({ body })).data.isPublished, false);
    assert.deepEqual(state.atomicQuery, { _id: ids.template, __v: 1 });
  });

  await t.test('allows course-group edits on assigned templates without changing student schedules', async (t) => {
    const state = fixture(t); state.assigned = true; state.template.isPublished = true;
    const slot = structuredClone(state.offerings[0].slots[1]); slot._id = ids.other; slot.groupNumber = 2;
    slot.sessions[0].day = 'monday'; state.offerings[0].slots.push(slot);
    const body = updateBody(); body.entries[0].tutorialSlot = ids.other;
    const result = await request({ body });
    assert.equal(result.status, 200); assert.equal(result.data.entries[0].tutorialSlot, ids.other);
    assert.equal(state.assigned, true);
  });

  for (const change of ['term', 'major', 'semester', 'groupNumber', 'isPublished']) {
    await t.test(`protects assigned group ${change}`, async (t) => {
      const state = fixture(t); state.assigned = true; state.template.isPublished = true;
      const body = updateBody(); body[change] = { term: ids.other, major: 'DMET', semester: 2, groupNumber: 4, isPublished: false }[change];
      assert.equal((await request({ body })).status, 409); assert.equal(state.updates.length, 0);
    });
  }

  for (const method of ['GET', 'PUT']) {
    await t.test(`requires authentication for ${method}`, async () => {
      assert.equal((await request({ method, authenticated: false })).status, 401);
    });
    for (const role of ['admin', 'advisor', 'student']) {
      await t.test(`rejects ${role} ${method}`, async (t) => {
        const state = fixture(t); state.role = role;
        assert.equal((await request({ method })).status, 403); assert.equal(state.updates.length, 0);
        if (method === 'GET') assert.equal((await request({ method, path: '' })).status, 403);
      });
    }
  }

  for (const [label, mutate, status] of [
    ['deleted template', (s) => { s.template = null; }, 404],
    ['stale version', (s) => { s.template.__v = 1; }, 409],
    ['simultaneous update', (s) => { s.concurrent = true; }, 409],
    ['duplicate study group', (s) => { s.duplicate = true; }, 409],
    ['concurrent duplicate group', (s) => { s.updateError = Object.assign(new Error('duplicate'), { code: 11000 }); }, 409],
    ['unpublished offering', (s) => { s.offerings[0].isPublished = false; }, 400],
    ['deleted offering', (s) => { s.offerings = []; }, 400],
    ['ineligible course', (s) => { s.offerings[0].eligibleGroups[0].major = 'DMET'; }, 400],
    ['overlapping slots', (s) => { s.offerings[0].slots[1].sessions[0].startMinute = 500; }, 409],
    ['deleted slot', (s) => { s.offerings[0].slots.pop(); }, 400],
    ['missing term', (s) => { s.termExists = false; }, 404],
  ]) {
    await t.test(`rejects ${label} without saving`, async (t) => {
      const state = fixture(t); mutate(state);
      const result = await request(); assert.equal(result.status, status, JSON.stringify(result));
      assert.equal(state.updates.length, 0);
    });
  }

  for (const [label, mutate] of [
    ['missing version', (body) => { delete body.expectedVersion; }],
    ['negative version', (body) => { body.expectedVersion = -1; }],
    ['fractional version', (body) => { body.expectedVersion = 0.5; }],
    ['string publication', (body) => { body.isPublished = 'true'; }],
    ['empty entries', (body) => { body.entries = []; }],
    ['duplicate entries', (body) => { body.entries.push({ ...body.entries[0] }); }],
    ['missing required group', (body) => { delete body.entries[0].tutorialSlot; }],
    ['ownership injection', (body) => { body.user = ids.user; }],
  ]) {
    await t.test(`rejects ${label}`, async (t) => {
      const state = fixture(t); const body = updateBody(); mutate(body);
      assert.equal((await request({ body })).status, 400); assert.equal(state.updates.length, 0);
    });
  }

  await t.test('validates template IDs and independent filters', async (t) => {
    fixture(t);
    assert.equal((await request({ path: '/invalid', method: 'GET' })).status, 400);
    for (const path of ['?semester=0', '?groupNumber=1.5', '?term=bad', '?major=bad', '?unknown=1']) {
      assert.equal((await request({ path, method: 'GET' })).status, 400);
    }
  });
});
