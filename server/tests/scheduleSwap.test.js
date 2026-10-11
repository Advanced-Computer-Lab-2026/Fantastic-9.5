import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { scheduleViewFixture, templateIds } from './helpers/scheduleViewFixture.js';

test('User story 34 eligible swap groups (isolated database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-schedule-swap-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}/api/schedules/me/swap-options`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });
  async function request(state, { query = '', authenticated = true } = {}) {
    const response = await fetch(`${origin}${query}`, {
      headers: authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {} });
    return { status: response.status, ...await response.json() };
  }

  await t.test('lists only exact course-code matches in the same term, across majors, excluding my group', async (t) => {
    const s = scheduleViewFixture(t); const r = await request(s);
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.groups.map((group) => group.templateId), [templateIds.exact]);
    const [group] = r.data.groups;
    assert.equal(group.major, 'DMET'); assert.equal(group.groupNumber, 1);
    assert.deepEqual(r.data.courseCodes, ['CSEN 102']); assert.equal(r.data.currentGroup, 3);
    assert.equal(String(s.templateFilter.term), ids.term); assert.equal(s.templateFilter.isPublished, true);
    assert.equal(String(s.templateFilter._id.$ne), ids.template);
    assert.equal('major' in s.templateFilter || 'semester' in s.templateFilter, false, 'no major or semester filter');
  });

  await t.test('each eligible group shows its complete lecture, tutorial and lab schedule', async (t) => {
    const s = scheduleViewFixture(t); const [group] = (await request(s)).data.groups;
    assert.deepEqual(group.courses[0].groups.map((slot) => [slot.type, slot.groupNumber]), [['lecture', 1], ['tutorial', 3]]);
    assert.deepEqual(group.courses[0].groups[0].sessions[0], { day: 'saturday', startMinute: 480, endMinute: 570, room: 'H1' });
    assert.equal(group.totalCreditHours, 4); assert.equal(JSON.stringify(group).includes('assignedCount'), false);
  });

  await t.test('a group with an additional or a missing subject is not eligible', async (t) => {
    const s = scheduleViewFixture(t); s.withMath();
    // Own set is now CSEN 102 + MATH 103: only the superset template matches; the CSEN-only groups do not.
    assert.deepEqual((await request(s)).data.groups.map((group) => group.templateId), [templateIds.superset]);
  });

  await t.test('loads all candidate offerings in a single query', async (t) => {
    const s = scheduleViewFixture(t); await request(s);
    assert.equal(s.offeringQueries, 1);
  });

  await t.test('incomplete templates are not offered as destinations', async (t) => {
    const s = scheduleViewFixture(t); s.templates[1].entries = [{ ...s.templates[1].entries[0], tutorialSlot: undefined }];
    assert.deepEqual((await request(s)).data.groups, []);
  });

  await t.test('no eligible groups returns a clear empty state', async (t) => {
    const s = scheduleViewFixture(t); s.templates = s.templates.filter((template) => template._id !== templateIds.exact);
    const r = await request(s);
    assert.equal(r.status, 200); assert.deepEqual(r.data.groups, []); assert.match(r.data.message, /exactly the same courses/);
  });

  await t.test('student without an assigned schedule gets guidance instead of groups', async (t) => {
    const s = scheduleViewFixture(t); s.schedule = null; const r = await request(s);
    assert.equal(r.status, 200); assert.deepEqual(r.data.groups, []); assert.equal(r.data.currentGroup, null);
    assert.match(r.data.message, /assigned schedule/);
  });

  await t.test('returns the swap deadline so the page can show it', async (t) => {
    const s = scheduleViewFixture(t); s.term.swapDeadline = '2027-01-28T00:00:00.000Z';
    assert.equal((await request(s)).data.term.swapDeadline, '2027-01-28T00:00:00.000Z');
  });

  await t.test('advising students are refused', async (t) => {
    const s = scheduleViewFixture(t); s.asAdvisingStudent({ processedAt: '2026-10-06T10:00:00Z' });
    const r = await request(s);
    assert.equal(r.status, 403); assert.match(r.error.message, /normal students/);
  });

  await t.test('staff roles, missing sessions and unknown filters are refused', async (t) => {
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const s = scheduleViewFixture(t); s.asStaff(role);
      assert.equal((await request(s)).status, 403);
    }
    const s = scheduleViewFixture(t);
    assert.equal((await request(s, { authenticated: false })).status, 401);
    assert.equal((await request(s, { query: `?student=${ids.other}` })).status, 400);
  });
});
