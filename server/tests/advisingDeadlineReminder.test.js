import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Notification } from '../src/models/Notification.js';
import { User } from '../src/models/User.js';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { runAdvisingDeadlineReminders } from '../src/services/advisingDeadlineReminder.service.js';
import { startAdvisingDeadlineReminders } from '../src/services/advisingDeadlineReminder.worker.js';
import { ADVISING_REMINDER_CHECK_INTERVAL_MS, ADVISING_REMINDER_PREVIEW_STUDENTS } from '../src/constants/academicRules.js';
import { advisingDeadlineFixture, ids, NOW } from './helpers/advisingDeadlineFixture.js';

const HOUR = 3600000;
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('#121 advising deadline reminders (isolated data and clock)', async (t) => {
  await t.test('assigned Advisors receive their own students and Coordinators receive the overview', async (t) => {
    const s = advisingDeadlineFixture(t); const before = structuredClone({ schedules: s.schedules, profiles: s.profiles });
    const result = await runAdvisingDeadlineReminders();
    assert.deepEqual(result, { created: 3, alreadySent: 0, failed: 0 });
    const advisor = s.notifications.find((notice) => notice.recipient === ids.advisor);
    const coordinator = s.notifications.find((notice) => notice.recipient === ids.coordinator);
    assert.match(advisor.message, /Student 1 \(64-10001\) — Draft/); assert.doesNotMatch(advisor.message, /Student 2/);
    assert.match(coordinator.message, /2 advising schedules/); assert.match(coordinator.message, /Student 2.*Ready for Student Review/);
    assert.match(advisor.title, /72 hours/); assert.match(advisor.message, /14 Nov 2026, 12:00 \(Africa\/Cairo\)/);
    assert.deepEqual(advisor.related, { kind: 'academicTerm', item: ids.term });
    assert.deepEqual({ schedules: s.schedules, profiles: s.profiles }, before);
  });
  await t.test('reruns and restarts preserve read status and create no duplicates', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    s.notifications[0].readAt = new Date(); const before = structuredClone(s.notifications);
    assert.deepEqual(await runAdvisingDeadlineReminders(), { created: 0, alreadySent: 3, failed: 0 });
    assert.deepEqual(s.notifications, before);
  });
  await t.test('the existing authenticated inbox API shows each recipient only their reminder', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'deadline-inbox-test-secret';
    const student = '700000000000000000000001';
    const roleOf = (id) => id === ids.coordinator ? 'coordinator' : id === student ? 'student' : 'advisor';
    t.mock.method(User, 'findById', (id) => ({ select: async () => ({ _id: id, role: roleOf(id), isActive: true, fullName: 'Test User' }) }));
    const owned = (notice, filter) => Object.entries(filter).every(([key, value]) => value?.$ne !== undefined
      ? notice[key] !== value.$ne : String(notice[key] ?? '') === String(value ?? ''));
    t.mock.method(Notification, 'countDocuments', async (filter) => s.notifications.filter((notice) => owned(notice, filter)).length);
    t.mock.method(Notification, 'find', (filter) => {
      let offset = 0, size = 20;
      const chain = { select: () => chain, sort: () => chain, skip: (value) => { offset = value; return chain; },
        limit: (value) => { size = value; return chain; }, lean: async () => s.notifications.filter((notice) => owned(notice, filter)).slice(offset, offset + size) };
      return chain;
    });
    const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
    t.after(async () => {
      server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
      if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
    });
    const base = `http://127.0.0.1:${server.address().port}/api/notifications`;
    for (const recipient of [ids.advisor, ids.coordinator, student]) {
      const response = await fetch(base, { headers: { Cookie: `session=${signSessionToken(recipient)}` } });
      assert.equal(response.status, 200); const data = (await response.json()).data;
      assert.equal(data.notifications.length, recipient === student ? 0 : 1);
      assert.equal(data.unreadCount, recipient === student ? 0 : 1);
      if (recipient === ids.advisor) assert.doesNotMatch(data.notifications[0].message, /Student 2/);
      if (recipient === ids.coordinator) assert.match(data.notifications[0].message, /Student 2/);
    }
    assert.equal((await fetch(base)).status, 401);
  });
  await t.test('concurrent evaluations and duplicate-key races do not double-notify', async (t) => {
    const s = advisingDeadlineFixture(t); s.duplicateRace = true;
    const results = await Promise.all([runAdvisingDeadlineReminders(), runAdvisingDeadlineReminders()]);
    assert.equal(s.notifications.length, 3); assert.equal(results.reduce((sum, result) => sum + result.failed, 0), 0);
    assert.equal(new Set(s.notifications.map((notice) => `${notice.recipient}:${notice.dedupeKey}`)).size, 3);
  });
  await t.test('the 24-hour window produces a second reminder, not another 72-hour reminder', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    t.mock.timers.setTime(NOW + 48 * HOUR);
    assert.equal((await runAdvisingDeadlineReminders()).created, 3);
    assert.equal(s.notifications.filter((notice) => notice.title.includes('24 hours')).length, 3);
    assert.equal((await runAdvisingDeadlineReminders()).created, 0);
  });
  await t.test('starting late sends only the current reminder window', async (t) => {
    const s = advisingDeadlineFixture(t); s.terms[0].advisingDeadline = new Date(NOW + 12 * HOUR);
    await runAdvisingDeadlineReminders();
    assert.equal(s.notifications.length, 3); assert.ok(s.notifications.every((notice) => notice.title.includes('24 hours')));
  });
  for (const hours of [-1, 0, 73]) {
    await t.test(`does not remind with ${hours} hours remaining`, async (t) => {
      const s = advisingDeadlineFixture(t); s.terms[0].advisingDeadline = new Date(NOW + hours * HOUR);
      assert.equal((await runAdvisingDeadlineReminders()).created, 0); assert.equal(s.notifications.length, 0);
      assert.equal(Notification.init.mock.callCount(), 0);
    });
  }
  await t.test('no configured term, no schedules and fully processed schedules are quiet', async (t) => {
    const s = advisingDeadlineFixture(t); const terms = s.terms; s.terms = [];
    assert.equal((await runAdvisingDeadlineReminders()).created, 0); s.terms = terms;
    for (const schedule of s.schedules) schedule.processedAt = new Date();
    assert.equal((await runAdvisingDeadlineReminders()).created, 0);
    s.schedules = []; assert.equal((await runAdvisingDeadlineReminders()).created, 0);
  });
  await t.test('normal students, inactive enrollment and deactivated student accounts are excluded', async (t) => {
    const s = advisingDeadlineFixture(t);
    s.addStudent(3); s.profiles[0].studentType = 'normal'; s.profiles[1].enrollmentStatus = 'inactive'; s.profiles[2].user.isActive = false;
    assert.equal((await runAdvisingDeadlineReminders()).created, 0);
  });
  await t.test('removed/deactivated Advisors and inactive/non-Coordinator staff receive nothing', async (t) => {
    const s = advisingDeadlineFixture(t); s.memberships[0].removedAt = new Date(); s.profiles[1].currentAdvisor.isActive = false;
    s.coordinators.push({ _id: ids.advisor, role: 'admin', isActive: true }, { _id: ids.otherAdvisor, role: 'coordinator', isActive: false });
    await runAdvisingDeadlineReminders();
    assert.deepEqual(s.notifications.map((notice) => notice.recipient), [ids.coordinator]);
  });
  await t.test('Coordinators cover unassigned drafts; missing schedules are not fabricated', async (t) => {
    const s = advisingDeadlineFixture(t); s.profiles[0].currentAdvisor = null; s.schedules.pop();
    await runAdvisingDeadlineReminders();
    assert.equal(s.notifications.length, 1); assert.equal(s.notifications[0].recipient, ids.coordinator);
  });
  await t.test('reassignment changes recipients at the next reminder window', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    s.profiles[0].currentAdvisor._id = ids.otherAdvisor; t.mock.timers.setTime(NOW + 48 * HOUR);
    await runAdvisingDeadlineReminders();
    const later = s.notifications.filter((notice) => notice.title.includes('24 hours'));
    assert.equal(later.length, 2); assert.ok(!later.some((notice) => notice.recipient === ids.advisor));
    assert.match(later.find((notice) => notice.recipient === ids.otherAdvisor).message, /2 advising schedules/);
  });
  await t.test('processing stops later reminders; reopening makes the schedule eligible again', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    for (const schedule of s.schedules) schedule.processedAt = new Date();
    t.mock.timers.setTime(NOW + 48 * HOUR); assert.equal((await runAdvisingDeadlineReminders()).created, 0);
    s.schedules[0].processedAt = null; s.schedules[0].readyForReviewAt = null;
    assert.equal((await runAdvisingDeadlineReminders()).created, 2);
  });
  await t.test('changed deadlines get new keys and multiple terms remain separate', async (t) => {
    const s = advisingDeadlineFixture(t); await runAdvisingDeadlineReminders();
    s.terms[0].advisingDeadline = new Date(NOW + 70 * HOUR);
    assert.equal((await runAdvisingDeadlineReminders()).created, 3);
    const otherTerm = '100000000000000000000002';
    s.terms.push({ ...s.terms[0], _id: otherTerm, season: 'spring' });
    s.schedules.push({ ...s.schedules[0], term: otherTerm });
    assert.equal((await runAdvisingDeadlineReminders()).created, 2);
    assert.equal(s.notifications.filter((notice) => notice.related.item === otherTerm).length, 2);
  });
  await t.test('summaries cap names without creating one notification per student', async (t) => {
    const s = advisingDeadlineFixture(t);
    for (let index = 3; index <= 12; index++) s.addStudent(index);
    await runAdvisingDeadlineReminders();
    const overview = s.notifications.find((notice) => notice.recipient === ids.coordinator);
    assert.equal(s.notifications.length, 3); assert.match(overview.message, /12 advising schedules/);
    assert.equal((overview.message.match(/Student \d+ \(/g) ?? []).length, ADVISING_REMINDER_PREVIEW_STUDENTS);
    assert.match(overview.message, /And 7 more/);
  });
  await t.test('one delivery failure does not stop others and is retried at the next check', async (t) => {
    const s = advisingDeadlineFixture(t); s.failedRecipients.add(ids.coordinator);
    assert.deepEqual(await runAdvisingDeadlineReminders(), { created: 2, failed: 1, alreadySent: 0 });
    s.failedRecipients.clear();
    assert.deepEqual(await runAdvisingDeadlineReminders(), { created: 1, failed: 0, alreadySent: 2 });
  });
  await t.test('a deadline reached during the check stops delivery', async (t) => {
    const s = advisingDeadlineFixture(t);
    t.mock.method(Notification, 'init', async () => { s.initialized = true; t.mock.timers.setTime(NOW + 72 * HOUR); });
    await runAdvisingDeadlineReminders(); assert.equal(s.notifications.length, 0);
  });
  await t.test('the worker runs immediately, repeats hourly and can stop', async (t) => {
    const s = advisingDeadlineFixture(t, { timers: true }); const stop = startAdvisingDeadlineReminders(); t.after(stop);
    await flush(); assert.equal(s.termReads, 1); assert.equal(s.notifications.length, 3);
    t.mock.timers.tick(ADVISING_REMINDER_CHECK_INTERVAL_MS); await flush(); assert.equal(s.termReads, 2);
    assert.equal(s.notifications.length, 3); stop();
    t.mock.timers.tick(ADVISING_REMINDER_CHECK_INTERVAL_MS); await flush(); assert.equal(s.termReads, 2);
  });
  await t.test('the worker skips overlapping checks and recovers from evaluation errors', async (t) => {
    const s = advisingDeadlineFixture(t, { timers: true }); let release;
    const gate = new Promise((resolve) => { release = resolve; });
    t.mock.method(Notification, 'init', async () => { s.initialized = true; await gate; });
    const stop = startAdvisingDeadlineReminders(); t.after(stop); await flush();
    t.mock.timers.tick(2 * ADVISING_REMINDER_CHECK_INTERVAL_MS); await flush();
    assert.equal(s.termReads, 1); release(); await flush();
    s.termFailure = true; t.mock.timers.tick(ADVISING_REMINDER_CHECK_INTERVAL_MS); await flush();
    assert.equal(s.logs.length, 1);
    s.termFailure = false; t.mock.timers.tick(ADVISING_REMINDER_CHECK_INTERVAL_MS); await flush();
    assert.equal(s.termReads, 3); assert.equal(s.notifications.length, 3);
  });
});
