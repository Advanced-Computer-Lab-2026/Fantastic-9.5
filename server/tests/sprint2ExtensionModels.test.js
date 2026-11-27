import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CalendarConnection } from '../src/models/CalendarConnection.js';
import { Schedule } from '../src/models/Schedule.js';
import { SwapRequest } from '../src/models/SwapRequest.js';
import { Notification } from '../src/models/Notification.js';
import { ScheduleActivity } from '../src/models/ScheduleActivity.js';
import { assertInvalid, assertValid, oid } from './helpers/modelAssert.js';

const connection = (extra = {}) => new CalendarConnection({ user: oid(), provider: 'google', accessToken: 'token', ...extra });

test('CalendarConnection (#116)', async (t) => {
  await t.test('connects with an OAuth token and is connected by default', async () => {
    await assertValid(connection());
    assert.equal(connection().status, 'connected');
  });

  await t.test('supports Google and Microsoft only; a new connection needs an access token', async () => {
    await assertInvalid(connection({ provider: 'yahoo' }), 'provider');
    await assertInvalid(connection({ accessToken: undefined }), 'accessToken');
    await assertInvalid(connection({ status: 'paused' }), 'status');
  });

  await t.test('tokens are hidden from queries and no password field exists', async () => {
    assert.equal(CalendarConnection.schema.path('accessToken').options.select, false);
    assert.equal(CalendarConnection.schema.path('refreshToken').options.select, false);
    assert.equal(CalendarConnection.schema.path('password'), undefined);
  });

  await t.test('each weekly meeting maps to one unique calendar event', async () => {
    const [offering, slot] = [oid(), oid()];
    const events = [{ offering, slot, providerEventId: 'a' }, { offering, slot, providerEventId: 'b' }];
    await assertInvalid(connection({ syncedEvents: events }), 'syncedEvents');
    await assertValid(connection({ syncedEvents: [events[0]] }));
    const sessions = events.map((event, index) => ({ ...event, sessionKey: `meeting-${index}` }));
    await assertValid(connection({ syncedEvents: sessions }));
    await assertInvalid(connection({ syncedEvents: [sessions[0], { ...sessions[1], sessionKey: sessions[0].sessionKey }] }), 'syncedEvents');
  });

  await t.test('one connection per user and provider', async () => {
    const [, options] = CalendarConnection.schema.indexes().find(([spec]) => JSON.stringify(spec) === JSON.stringify({ user: 1, provider: 1 }));
    assert.equal(options.unique, true);
  });
});

const schedule = (extra = {}) => new Schedule({ student: oid(), term: oid(), lastUpdatedBy: oid(), ...extra });

test('Schedule extensions (#60, #102) keep existing documents unchanged', async (t) => {
  await t.test('existing schedules gain no new fields', async () => {
    const doc = schedule({ entries: [{ offering: oid() }] });
    await assertValid(doc);
    assert.equal(doc.bachelorProject, undefined);
    assert.equal(doc.entries[0].extraHoursRequest, undefined);
    assert.equal(doc.toObject().bachelorProject, undefined);
  });

  await t.test('bachelor project is taken in Winter or Spring and records who added it', async () => {
    await assertValid(schedule({ bachelorProject: { season: 'winter', addedBy: oid() } }));
    await assertInvalid(schedule({ bachelorProject: { season: 'summer', addedBy: oid() } }), 'bachelorProject.season');
    await assertInvalid(schedule({ bachelorProject: { season: 'spring' } }), 'bachelorProject.addedBy');
  });

  await t.test('an entry can point at the extra-hours request that added it', async () => {
    const request = oid();
    assert.equal(String(schedule({ entries: [{ offering: oid(), extraHoursRequest: request }] }).entries[0].extraHoursRequest), String(request));
  });

  await t.test('processed / ready-for-review fields still drive the derived status', async () => {
    const doc = schedule();
    assert.equal(doc.readyForReviewAt, null);
    assert.equal(doc.processedAt, null);
  });
});

test('SwapRequest extensions (#38) are optional', async (t) => {
  const swap = (extra = {}) => new SwapRequest({ student: oid(), term: oid(), desiredGroupNumbers: [2], ...extra });
  await t.test('existing requests stay valid and open, with no new fields set', async () => {
    const doc = swap();
    await assertValid(doc);
    assert.equal(doc.status, 'open');
    assert.equal(doc.completedWith, undefined);
  });
  await t.test('a completed swap can record its partner and the new group', async () => {
    await assertValid(swap({ status: 'completed', completedWith: oid(), newGroupNumber: 2 }));
    await assertInvalid(swap({ newGroupNumber: 0 }), 'newGroupNumber');
  });
});

test('Notification dedupeKey (#121) is optional and unique per recipient', async (t) => {
  await t.test('existing notifications stay valid without it', async () => {
    await assertValid(new Notification({ recipient: oid(), title: 't', message: 'm' }));
  });
  await t.test('the idempotency index applies only when a key is set', async () => {
    const found = Notification.schema.indexes().find(([spec]) => JSON.stringify(spec) === JSON.stringify({ recipient: 1, dedupeKey: 1 }));
    assert.equal(found[1].unique, true);
    assert.deepEqual(found[1].partialFilterExpression, { dedupeKey: { $type: 'string' } });
  });
});

test('ScheduleActivity (#123) is an append-only entry', async (t) => {
  const entry = (extra = {}) => new ScheduleActivity({
    student: oid(), term: oid(), action: 'processed', scheduleVersion: 1, performedBy: oid(), performedByRole: 'advisor', ...extra,
  });
  await t.test('records a processing without a reopening reason', async () => {
    await assertValid(entry());
    assert.equal(entry().reopenReason, null);
  });
  await t.test('a reopening must record its reason; actions and roles are restricted', async () => {
    await assertInvalid(entry({ action: 'reopened' }), 'reopenReason');
    await assertValid(entry({ action: 'reopened', reopenReason: 'Wrong lab group' }));
    await assertInvalid(entry({ action: 'deleted' }), 'action');
    await assertInvalid(entry({ performedByRole: 'janitor' }), 'performedByRole');
    await assertInvalid(entry({ scheduleVersion: 0 }), 'scheduleVersion');
  });
  await t.test('has no updatedAt, so entries are never edited', async () => {
    assert.equal(ScheduleActivity.schema.options.timestamps.updatedAt, false);
  });
});
