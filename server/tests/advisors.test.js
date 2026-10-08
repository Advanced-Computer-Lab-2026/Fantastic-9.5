import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import * as advisorService from '../src/services/advisor.service.js';
import { fixture, ids, membership, barrier } from './helpers/advisorFixture.js';

test('Requirements 11 and 12 advisor membership (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'advisor-membership-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/advisors`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  async function request({ method = 'GET', path = '/lookup?email=amr.talaat%40guc.edu.eg',
    body, authenticated = true } = {}) {
    const response = await fetch(base + path, { method,
      headers: { 'Content-Type': 'application/json',
        ...(authenticated ? { Cookie: `session=${signSessionToken(ids.coordinator)}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  }
  const operations = [
    { label: 'lookup' },
    { label: 'add', method: 'POST', path: '', body: { email: 'amr.talaat@guc.edu.eg' } },
    { label: 'remove', method: 'PATCH', path: '/remove', body: { email: 'amr.talaat@guc.edu.eg' } },
  ];

  await t.test('lookup displays a seeded advisor without creating membership or leaking private fields', async (t) => {
    const state = fixture(t);
    const result = await request();
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true, data: { advisor: {
      userId: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg', isActive: true,
      isInAdvisingSystem: false, addedAt: null, removedAt: null,
    } } });
    assert.equal(state.writes.length, 0);
  });
  await t.test('lookup distinguishes current and removed membership', async (t) => {
    const state = fixture(t);
    state.profile = membership();
    assert.equal((await request()).body.data.advisor.isInAdvisingSystem, true);
    state.profile.removedAt = new Date('2026-10-02T12:00:00Z');
    const advisor = (await request()).body.data.advisor;
    assert.equal(advisor.isInAdvisingSystem, false);
    assert.equal(advisor.removedAt, state.profile.removedAt.toISOString());
  });
  await t.test('trims and normalizes email for lookup, addition and removal', async (t) => {
    const state = fixture(t);
    assert.equal((await request({ path: `/lookup?${new URLSearchParams({ email: ' AMR.TALAAT@GUC.EDU.EG ' })}` })).status, 200);
    for (const operation of operations.slice(1)) {
      assert.equal((await request({ ...operation, body: { email: ' AMR.TALAAT@GUC.EDU.EG ' } })).status, 200);
    }
    assert.ok(state.lookups.every((filter) => filter.email === 'amr.talaat@guc.edu.eg' && filter.role === 'advisor'));
  });

  for (const operation of operations) {
    await t.test(`${operation.label} requires an authenticated session`, async (t) => {
      const state = fixture(t);
      assert.equal((await request({ ...operation, authenticated: false })).status, 401);
      assert.equal(state.lookups.length, 0);
    });
    for (const role of ['admin', 'advisor', 'student']) {
      await t.test(`${operation.label} rejects ${role}`, async (t) => {
        const state = fixture(t); state.role = role;
        assert.equal((await request(operation)).status, 403);
        assert.equal(state.lookups.length, 0);
      });
    }
    await t.test(`${operation.label} rejects deactivated coordinators`, async (t) => {
      const state = fixture(t); state.active = false;
      assert.equal((await request(operation)).status, 401);
      assert.equal(state.lookups.length, 0);
    });
    for (const role of [null, 'admin', 'coordinator', 'student']) {
      await t.test(`${operation.label} rejects ${role ?? 'missing'} target accounts`, async (t) => {
        const state = fixture(t);
        if (role) state.advisor.role = role;
        else state.advisor = null;
        const result = await request(operation);
        assert.equal(result.status, 404);
        assert.match(result.body.error.message, /No advisor account/);
        assert.equal(state.writes.length, 0);
      });
    }
  }

  for (const [label, email] of [
    ['empty', ''], ['whitespace', '   '], ['wrong domain', 'advisor@gmail.com'],
    ['student domain', 'advisor@student.guc.edu.eg'], ['missing local part', '@guc.edu.eg'],
    ['spaces', 'amr talaat@guc.edu.eg'], ['two at signs', 'amr@talaat@guc.edu.eg'],
    ['domain suffix', 'amr@guc.edu.eg.attacker.com'],
  ]) {
    await t.test(`rejects ${label} emails before advisor lookup`, async (t) => {
      const state = fixture(t);
      assert.equal((await request({ path: `/lookup?${new URLSearchParams({ email })}` })).status, 400);
      for (const operation of operations.slice(1)) {
        assert.equal((await request({ ...operation, body: { email } })).status, 400);
      }
      assert.equal(state.lookups.length, 0);
    });
  }
  for (const body of [{}, { email: null }, { email: 123 }, { email: ['amr.talaat@guc.edu.eg'] },
    { email: { $ne: null } }, { email: 'amr.talaat@guc.edu.eg', role: 'coordinator' },
    { email: 'amr.talaat@guc.edu.eg', userId: ids.coordinator },
    { email: 'amr.talaat@guc.edu.eg', removedAt: null }]) {
    await t.test(`rejects invalid membership body ${JSON.stringify(body)}`, async (t) => {
      const state = fixture(t);
      for (const operation of operations.slice(1)) assert.equal((await request({ ...operation, body })).status, 400);
      assert.equal(state.lookups.length, 0);
    });
  }
  await t.test('rejects missing bodies and unknown, repeated or injectable query parameters', async (t) => {
    const state = fixture(t);
    for (const operation of operations.slice(1)) assert.equal((await request({ ...operation, body: undefined })).status, 400);
    for (const path of ['/lookup', '/lookup?email=a%40guc.edu.eg&email=b%40guc.edu.eg',
      '/lookup?email=amr.talaat%40guc.edu.eg&role=coordinator', '/lookup?email[$ne]=null']) {
      assert.equal((await request({ path })).status, 400);
    }
    assert.equal(state.lookups.length, 0);
  });

  await t.test('adds a first membership without creating or changing the user', async (t) => {
    const state = fixture(t);
    const identity = structuredClone(state.advisor);
    const result = await request(operations[1]);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.advisor.isInAdvisingSystem, true);
    assert.ok(state.profile.addedAt instanceof Date);
    assert.equal(state.profile.user, ids.advisor);
    assert.equal(state.profile.removedAt, null);
    assert.equal(state.writes.length, 1);
    assert.deepEqual(state.advisor, identity);
    assert.equal((await request()).body.data.advisor.isInAdvisingSystem, true);
  });
  await t.test('restores the same profile with a new addition date and cleared removal date', async (t) => {
    const state = fixture(t);
    state.profile = membership(new Date('2026-10-02T12:00:00Z'));
    const original = structuredClone(state.profile);
    assert.equal((await request(operations[1])).status, 200);
    assert.equal(state.profile._id, original._id);
    assert.ok(state.profile.addedAt > original.addedAt);
    assert.equal(state.profile.removedAt, null);
    assert.equal(state.writes[0].operation, 'update');
  });
  await t.test('duplicate addition preserves the original membership date', async (t) => {
    const state = fixture(t); state.profile = membership();
    const original = structuredClone(state.profile);
    assert.equal((await request(operations[1])).status, 409);
    assert.deepEqual(state.profile, original);
    assert.equal(state.writes.length, 0);
  });
  await t.test('removal preserves identity, assignments, schedules, academic history and profile', async (t) => {
    const state = fixture(t); state.profile = membership();
    const history = structuredClone(state.history);
    const identity = structuredClone(state.advisor);
    const original = structuredClone(state.profile);
    const result = await request(operations[2]);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.advisor.isInAdvisingSystem, false);
    assert.ok(state.profile.removedAt instanceof Date);
    assert.equal(state.profile._id, original._id);
    assert.deepEqual(state.profile.addedAt, original.addedAt);
    assert.deepEqual(state.history, history);
    assert.deepEqual(state.advisor, identity);
    assert.equal((await request()).body.data.advisor.isInAdvisingSystem, false);
  });
  await t.test('repeated removal preserves its first timestamp and a missing membership is a conflict', async (t) => {
    const state = fixture(t);
    assert.equal((await request(operations[2])).status, 409);
    state.profile = membership(new Date('2026-10-02T12:00:00Z'));
    const original = structuredClone(state.profile);
    assert.equal((await request(operations[2])).status, 409);
    assert.deepEqual(state.profile, original);
    assert.equal(state.writes.length, 0);
  });
  await t.test('inactive advisors can be looked up and removed but cannot be added', async (t) => {
    const state = fixture(t); state.advisor.isActive = false;
    assert.equal((await request()).body.data.advisor.isActive, false);
    assert.equal((await request(operations[1])).status, 409);
    state.profile = membership();
    assert.equal((await request(operations[2])).status, 200);
    assert.equal((await request(operations[1])).status, 409);
    assert.equal(state.writes.length, 1);
  });

  for (const scenario of ['first addition', 'restoration', 'removal']) {
    await t.test(`concurrent ${scenario} has one winner and one unchanged conflict`, async (t) => {
      const state = fixture(t);
      if (scenario === 'first addition') state.beforeCreate = barrier();
      else {
        state.profile = membership(scenario === 'restoration' ? new Date('2026-10-02T12:00:00Z') : null);
        state.beforeUpdate = barrier();
      }
      const operation = scenario === 'removal' ? operations[2] : operations[1];
      const results = await Promise.all([request(operation), request(operation)]);
      assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
      assert.equal(state.writes.length, 1);
      assert.equal(state.emailDelivery.emails.length, 1);
      assert.equal(state.profile.removedAt == null, scenario !== 'removal');
      assert.match(results.find((result) => result.status === 409).body.error.message, /Look up/);
    });
  }
  await t.test('service guards reject direct non-coordinator callers before database access', async (t) => {
    const state = fixture(t);
    for (const action of Object.values(advisorService)) {
      await assert.rejects(() => action(state.advisor.email, { role: 'admin' }), { statusCode: 403 });
      await assert.rejects(() => action(state.advisor.email, null), { statusCode: 403 });
    }
    assert.equal(state.lookups.length, 0);
  });

  await t.test('#13 sends the advisor a membership email for addition, removal and restoration', async (t) => {
    const state = fixture(t);
    await request();
    assert.equal(state.emailDelivery.emails.length, 0);
    const added = await request(operations[1]);
    assert.equal(added.body.data.emailNotification.status, 'sent');
    const firstKey = state.emailDelivery.emails[0].headers['Idempotency-Key'];
    const removed = await request(operations[2]);
    assert.equal(removed.body.data.emailNotification.event, 'removed');
    const restored = await request(operations[1]);
    assert.equal(restored.body.data.emailNotification.event, 'added');
    assert.equal(state.emailDelivery.emails.length, 3);
    assert.ok(state.emailDelivery.emails.every((email) => email.body.to[0] === 'amr.talaat@guc.edu.eg'));
    assert.match(state.emailDelivery.emails[1].body.text, /previous schedule activity and current student assignments have been preserved/);
    assert.notEqual(state.emailDelivery.emails[1].headers['Idempotency-Key'], firstKey);
    assert.notEqual(state.emailDelivery.emails[2].headers['Idempotency-Key'], firstKey);
    assert.match(state.emailDelivery.emails[2].body.subject, /added/);
    assert.equal((await request(operations[1])).status, 409);
    assert.equal(state.emailDelivery.emails.length, 3);
  });
  await t.test('email failure preserves the successful membership and retry uses the same event key', async (t) => {
    const state = fixture(t); state.emailDelivery.status = 503;
    const result = await request(operations[1]);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.advisor.isInAdvisingSystem, true);
    const notification = result.body.data.emailNotification;
    assert.equal(notification.status, 'failed');
    assert.match(notification.message, /membership change is saved/);
    const original = structuredClone(state.profile);
    const key = state.emailDelivery.emails[0].headers['Idempotency-Key'];
    state.emailDelivery.status = 200;
    const retried = await request({ method: 'POST', path: '/notify', body: {
      email: ' AMR.TALAAT@GUC.EDU.EG ', event: notification.event, changedAt: notification.changedAt,
    } });
    assert.equal(retried.status, 200);
    assert.equal(retried.body.data.emailNotification.status, 'sent');
    assert.deepEqual(state.profile, original);
    assert.equal(state.writes.length, 1);
    assert.equal(state.emailDelivery.emails[1].headers['Idempotency-Key'], key);
    assert.deepEqual(state.emailDelivery.emails[1].body, state.emailDelivery.emails[0].body);
  });
  await t.test('missing email configuration reports failure without breaking membership management', async (t) => {
    const state = fixture(t); delete process.env.RESEND_API_KEY;
    const result = await request(operations[1]);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.emailNotification.status, 'failed');
    assert.equal(state.emailDelivery.emails.length, 0);
    assert.equal(state.profile.removedAt, null);
  });
  await t.test('retry rejects missing or stale membership events without sending an email', async (t) => {
    const state = fixture(t);
    const input = { email: state.advisor.email, event: 'added', changedAt: new Date().toISOString() };
    assert.equal((await request({ method: 'POST', path: '/notify', body: input })).status, 409);
    state.profile = membership();
    assert.equal((await request({ method: 'POST', path: '/notify', body: input })).status, 409);
    input.changedAt = state.profile.addedAt.toISOString(); input.event = 'removed';
    assert.equal((await request({ method: 'POST', path: '/notify', body: input })).status, 409);
    assert.equal(state.emailDelivery.emails.length, 0);
  });
  await t.test('removal email can be retried for an inactive advisor without changing history', async (t) => {
    const state = fixture(t); state.profile = membership(); state.advisor.isActive = false;
    state.emailDelivery.failure = new Error('Network unavailable');
    const result = await request(operations[2]);
    assert.equal(result.body.data.emailNotification.status, 'failed');
    state.emailDelivery.failure = null;
    const result2 = await request({ method: 'POST', path: '/notify', body: {
      email: state.advisor.email, event: 'removed', changedAt: result.body.data.emailNotification.changedAt,
    } });
    assert.equal(result2.status, 200);
    assert.equal(result2.body.data.emailNotification.status, 'sent');
    assert.equal(state.writes.length, 1);
  });
  await t.test('email retry validates input and enforces coordinator access', async (t) => {
    const state = fixture(t); state.profile = membership();
    const input = { email: state.advisor.email, event: 'added', changedAt: state.profile.addedAt.toISOString() };
    const operation = { method: 'POST', path: '/notify', body: input };
    assert.equal((await request({ ...operation, authenticated: false })).status, 401);
    for (const role of ['admin', 'advisor', 'student']) {
      state.role = role; assert.equal((await request(operation)).status, 403);
    }
    state.role = 'coordinator'; state.active = false;
    assert.equal((await request(operation)).status, 401);
    state.active = true;
    for (const body of [{ ...input, event: 'unknown' }, { ...input, changedAt: null },
      { ...input, changedAt: 'invalid' }, { ...input, changedAt: {} }, { ...input, role: 'coordinator' },
      { email: input.email }, { ...input, email: [] }]) {
      assert.equal((await request({ ...operation, body })).status, 400);
    }
    assert.equal(state.emailDelivery.emails.length, 0);
  });
});
