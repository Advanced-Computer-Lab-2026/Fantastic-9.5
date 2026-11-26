import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, afterEach, before, mock, test } from 'node:test';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { signSessionToken } from '../src/services/session.service.js';

const owner = '64a000000000000000000001';
const other = '64a000000000000000000002';
const ownId = '64b000000000000000000001';
const otherId = '64b000000000000000000002';
const originalReadAt = new Date('2026-10-01T12:00:00Z');
let records;
let server;
let base;

function matches(record, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === 'object' && '$ne' in value) return record[key] !== value.$ne;
    return record[key] === value;
  });
}

function query(value) {
  let skip = 0;
  let limit = Infinity;
  return {
    select() { return this; },
    sort(order) {
      assert.deepEqual(order, { createdAt: -1, _id: -1 });
      value.sort((a, b) => b.createdAt - a.createdAt || b._id.localeCompare(a._id));
      return this;
    },
    skip(count) { skip = count; return this; },
    limit(count) { limit = count; return this; },
    lean: async () => structuredClone(Array.isArray(value) ? value.slice(skip, skip + limit) : value),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
}

function fixtures(role = 'student', active = true) {
  records = [
    { _id: ownId, recipient: owner, title: 'Your schedule', message: 'Review your schedule.', createdAt: new Date('2026-10-02'), readAt: null },
    { _id: otherId, recipient: other, title: 'Private update', message: 'Another user only.', createdAt: new Date('2026-10-03'), readAt: null },
  ];
  const session = { testTransaction: true };
  mock.method(mongoose.connection, 'transaction', async (callback) => {
    const snapshot = structuredClone(records);
    try { return await callback(session); }
    catch (error) { records = snapshot; throw error; }
  });
  mock.method(Notification, 'updateMany', async (filter, update, options) => {
    assert.equal(options.session, session);
    let modifiedCount = 0;
    for (const record of records) {
      if (matches(record, filter)) { Object.assign(record, update.$set); modifiedCount++; }
    }
    return { modifiedCount };
  });
  mock.method(User, 'findById' , () => query({ _id: owner, role, isActive: active, email: 'owner@guc.edu.eg', fullName: 'Owner' }));
  mock.method(Notification, 'find', (filter) => query(records.filter((record) => matches(record, filter))));
  mock.method(Notification, 'countDocuments', async (filter) => records.filter((record) => matches(record, filter)).length);
  mock.method(Notification, 'findOne', (filter) => query(records.find((record) => matches(record, filter)) ?? null));
  mock.method(Notification, 'findOneAndUpdate', (filter, update, options) => {
    assert.deepEqual(Object.keys(update), ['$set']);
    assert.deepEqual(Object.keys(update.$set), ['readAt']);
    assert.equal(options.new, true);
    const record = records.find((item) => matches(item, filter));
    if (record) Object.assign(record, update.$set);
    return query(record ?? null);
  });
}

async function request(path = '/api/notifications', { auth = true, method = 'GET', body } = {}) {
  const headers = { ...(auth ? { Cookie: `session=${signSessionToken(owner)}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}) };
  const response = await fetch(base + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  process.env.JWT_SECRET = 'notification-test-only-secret';
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterEach(() => mock.restoreAll());
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

for (const role of ['student', 'advisor', 'coordinator', 'admin']) {
  test(`${role} lists and opens only own notifications, and can mark them read`, async () => {
    fixtures(role);
    const result = await request(`/api/notifications?recipient=${other}&userId=${other}`);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.pagination.total, 1);
    assert.deepEqual(result.body.data.notifications.map((item) => item.id), [ownId]);
    assert.equal(result.body.data.notifications[0].recipient, undefined);
    const detail = await request(`/api/notifications/${ownId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.notification.id, ownId);
    assert.equal(detail.body.data.notification.title, 'Your schedule');
    assert.equal(detail.body.data.notification.recipient, undefined);
    assert.equal((await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' })).status, 200);
    assert.ok(records[0].readAt instanceof Date);
  });
}

test('notification listing, detail and read endpoints require authentication', async () => {
  assert.equal((await request('/api/notifications', { auth: false })).status, 401);
  assert.equal((await request(`/api/notifications/${ownId}`, { auth: false })).status, 401);
  assert.equal((await request(`/api/notifications/${ownId}/read`, { auth: false, method: 'PATCH' })).status, 401);
});

test('deactivated sessions cannot list or change notifications', async () => {
  fixtures('student', false);
  assert.equal((await request()).status, 401);
  assert.equal((await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' })).status, 401);
  assert.equal(Notification.findOneAndUpdate.mock.callCount(), 0);
});

test('foreign and nonexistent notifications return the same 404 without modifying data', async () => {
  fixtures();
  const foreignDetail = await request(`/api/notifications/${otherId}`);
  const missingDetail = await request('/api/notifications/64b000000000000000000099');
  assert.equal(foreignDetail.status, 404);
  assert.deepEqual(foreignDetail.body, missingDetail.body);
  const foreign = await request(`/api/notifications/${otherId}/read`, { method: 'PATCH', body: { recipient: other } });
  const missing = await request('/api/notifications/64b000000000000000000099/read', { method: 'PATCH' });
  assert.equal(foreign.status, 404);
  assert.deepEqual(foreign.body, missing.body);
  assert.equal(records[1].readAt, null);
});

test('marking an unread notification persists across subsequent list requests', async () => {
  fixtures();
  const update = await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' });
  assert.equal(update.status, 200);
  const inbox = await request();
  assert.equal(inbox.body.data.notifications[0].readAt, update.body.data.notification.readAt);
});

test('repeated and concurrent marks preserve the first read timestamp', async () => {
  fixtures();
  const results = await Promise.all(Array.from({ length: 3 }, () => request(`/api/notifications/${ownId}/read`, { method: 'PATCH' })));
  assert.ok(results.every((result) => result.status === 200));
  const dates = results.map((result) => result.body.data.notification.readAt);
  assert.equal(new Set(dates).size, 1);
});

test('already read notification keeps its original timestamp', async () => {
  fixtures();
  records[0].readAt = originalReadAt;
  const result = await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' });
  assert.equal(result.body.data.notification.readAt, originalReadAt.toISOString());
});

test('client cannot override recipient, content or read timestamp', async () => {
  fixtures();
  await request(`/api/notifications/${ownId}/read`, { method: 'PATCH', body: {
    recipient: other, title: 'Changed', readAt: '2000-01-01', userId: other,
  } });
  assert.equal(records[0].recipient, owner);
  assert.equal(records[0].title, 'Your schedule');
  assert.ok(records[0].readAt.getFullYear() > 2000);
});

test('invalid notification ID is rejected before database access', async () => {
  fixtures();
  assert.equal((await request('/api/notifications/not-an-id')).status, 400);
  assert.equal((await request('/api/notifications/not-an-id/read', { method: 'PATCH' })).status, 400);
  assert.equal(Notification.find.mock.callCount(), 0);
  assert.equal(Notification.findOne.mock.callCount(), 0);
  assert.equal(Notification.findOneAndUpdate.mock.callCount(), 0);
});

for (const value of ['0', '-1', '1.5', 'abc', '1000000', '1&page=2', '%20', '']) {
  test(`invalid page ${JSON.stringify(value)} is rejected`, async () => {
    fixtures();
    assert.equal((await request(`/api/notifications?page=${value}`)).status, 400);
    assert.equal(Notification.find.mock.callCount(), 0);
  });
}

test('empty inbox returns an empty list and usable pagination', async () => {
  fixtures(); records = [];
  assert.deepEqual((await request()).body.data, {
    notifications: [], unreadCount: 0, pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
  });
});

test('pagination is newest first with stable ID ordering and excludes other recipients', async () => {
  fixtures();
  records.push(...Array.from({ length: 24 }, (_, index) => ({
    _id: (index + 100).toString(16).padStart(24, '0'), recipient: owner,
    title: `Update ${index}`, message: 'Text', createdAt: new Date('2026-10-05'), readAt: null,
  })));
  const first = (await request()).body.data;
  const second = (await request('/api/notifications?page=2')).body.data;
  assert.equal(first.notifications.length, 20);
  assert.equal(second.notifications.length, 5);
  assert.equal(first.pagination.total, 25);
  assert.equal(first.pagination.totalPages, 2);
  const ids = [...first.notifications, ...second.notifications].map((item) => item.id);
  assert.equal(new Set(ids).size, 25);
  assert.equal(ids.at(-1), ownId);
  assert.equal(first.notifications[0].title, 'Update 23');
  assert.equal(ids.includes(otherId), false);
});

for (const status of ['all', 'unread', 'read']) {
  test(`${status} filter is applied before pagination and remains recipient-scoped`, async () => {
    fixtures();
    records.push(...Array.from({ length: 24 }, (_, index) => ({
      _id: (index + 100).toString(16).padStart(24, '0'), recipient: owner,
      title: 'Update', message: 'Text', createdAt: new Date('2026-10-05'),
      readAt: index % 2 ? originalReadAt : null,
    })));
    const { body } = await request(`/api/notifications?status=${status}&recipient=${other}`);
    const expectedTotal = status === 'all' ? 25 : status === 'unread' ? 13 : 12;
    assert.equal(body.data.pagination.total, expectedTotal);
    assert.equal(body.data.notifications.length, Math.min(20, expectedTotal));
    assert.ok(body.data.notifications.every((item) => item.id !== otherId));
    if (status !== 'all') assert.ok(body.data.notifications.every((item) => status === 'read' ? item.readAt : !item.readAt));
  });
}
for (const status of ['invalid', '', 'read&status=unread', 'READ']) {
  test(`invalid status ${JSON.stringify(status)} is rejected`, async () => {
    fixtures();
    assert.equal((await request(`/api/notifications?status=${status}`)).status, 400);
    assert.equal(Notification.find.mock.callCount(), 0);
  });
}
test('marking the final unread item returns a valid empty first page', async () => {
  fixtures();
  await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' });
  const { body } = await request('/api/notifications?status=unread&page=2');
  assert.deepEqual(body.data.notifications, []);
  assert.equal(body.data.pagination.page, 1);
  assert.equal(body.data.pagination.total, 0);
  assert.equal((await request('/api/notifications?status=read')).body.data.notifications[0].id, ownId);
});

test('unread count includes every owned unread notification, independent of page and filter', async () => {
  fixtures();
  records.push(...Array.from({ length: 25 }, (_, i) => ({
    _id: String(i), recipient: owner, readAt: i === 0 ? originalReadAt : null,
  })));
  const { status, body } = await request(`/api/notifications/unread-count?recipient=${other}&status=read&page=2`);
  assert.equal(status, 200);
  assert.deepEqual(body.data, { unreadCount: 25 });
  await request(`/api/notifications/${ownId}/read`, { method: 'PATCH' });
  assert.equal((await request('/api/notifications/unread-count')).body.data.unreadCount, 24);
});
test('unread count is zero for an empty inbox', async () => {
  fixtures(); records = [];
  assert.equal((await request('/api/notifications/unread-count')).body.data.unreadCount, 0);
});
test('unread count requires an active session', async () => {
  assert.equal((await request('/api/notifications/unread-count', { auth: false })).status, 401);
  fixtures('student', false);
  assert.equal((await request('/api/notifications/unread-count')).status, 401);
  assert.equal(Notification.countDocuments.mock.callCount(), 0);
});

test('mark all reads owned unread notifications across pages and preserves existing timestamps', async () => {
  fixtures();
  records.push(...Array.from({ length: 25 }, (_, i) => ({
    _id: String(i), recipient: owner, readAt: i === 0 ? originalReadAt : null,
  })));
  const { status, body } = await request('/api/notifications/read-all', {
    method: 'PATCH', body: { recipient: other, readAt: '2000-01-01', status: 'read' },
  });
  assert.equal(status, 200);
  assert.equal(body.data.markedCount, 25);
  assert.equal(records[1].readAt, null);
  assert.equal(records[2].readAt, originalReadAt);
  assert.ok(records.filter((item) => item.recipient === owner).every((item) => item.readAt));
  assert.equal((await request('/api/notifications/unread-count')).body.data.unreadCount, 0);
  assert.equal(mongoose.connection.transaction.mock.callCount(), 1);
});
test('repeated mark all is harmless and does not rewrite read timestamps', async () => {
  fixtures();
  await request('/api/notifications/read-all', { method: 'PATCH' });
  const first = records[0].readAt;
  const { body } = await request('/api/notifications/read-all', { method: 'PATCH' });
  assert.equal(body.data.markedCount, 0);
  assert.equal(records[0].readAt, first);
});
test('mark all requires an active authenticated session', async () => {
  assert.equal((await request('/api/notifications/read-all', { method: 'PATCH', auth: false })).status, 401);
  fixtures('student', false);
  assert.equal((await request('/api/notifications/read-all', { method: 'PATCH' })).status, 401);
  assert.equal(Notification.updateMany.mock.callCount(), 0);
});
test('bulk write errors propagate and roll back the transaction', async () => {
  fixtures();
  mock.method(Notification, 'updateMany', async () => {
    records[0].readAt = new Date();
    throw new Error('Simulated bulk failure');
  });
  mock.method(console, 'error', () => {});
  assert.equal((await request('/api/notifications/read-all', { method: 'PATCH' })).status, 500);
  assert.equal(records[0].readAt, null);
});
test('bulk read leaves the unread filter empty and resets out-of-range pagination', async () => {
  fixtures();
  await request('/api/notifications/read-all', { method: 'PATCH' });
  const { body } = await request('/api/notifications?status=unread&page=2');
  assert.equal(body.data.unreadCount, 0);
  assert.equal(body.data.pagination.page, 1);
  assert.deepEqual(body.data.notifications, []);
});

test('each notification says what it is about, when it has a related item', async () => {
  fixtures(); records = [];
  records.push(
    { _id: 'a'.repeat(24), recipient: owner, title: 'Request approved', message: 'Text', createdAt: new Date('2026-10-06'), readAt: null,
      related: { kind: 'extraHoursRequest', item: 'b'.repeat(24) } },
    { _id: 'c'.repeat(24), recipient: owner, title: 'Plain update', message: 'Text', createdAt: new Date('2026-10-05'), readAt: null },
  );
  const { notifications } = (await request()).body.data;
  assert.deepEqual(notifications.map((item) => item.related), [{ kind: 'extraHoursRequest', id: 'b'.repeat(24) }, null]);
});

test('a read notification can be marked unread again, only by its recipient', async () => {
  fixtures();
  records[0].readAt = originalReadAt;
  const result = await request(`/api/notifications/${ownId}/unread`, { method: 'PATCH' });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.notification.readAt, null);
  assert.equal(records[0].readAt, null);
  assert.equal((await request('/api/notifications/unread-count')).body.data.unreadCount, 1);

  records[1].readAt = originalReadAt;
  const foreign = await request(`/api/notifications/${otherId}/unread`, { method: 'PATCH' });
  assert.equal(foreign.status, 404);
  assert.equal(records[1].readAt, originalReadAt);
  assert.equal((await request('/api/notifications/not-an-id/unread', { method: 'PATCH' })).status, 400);
  assert.equal((await request(`/api/notifications/${ownId}/unread`, { auth: false, method: 'PATCH' })).status, 401);
});
