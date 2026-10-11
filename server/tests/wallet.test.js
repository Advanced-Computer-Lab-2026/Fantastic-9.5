import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { getMyWallet } from '../src/services/wallet.service.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { walletFixture } from './helpers/walletFixture.js';

test('User story 89 own wallet (isolated read-only database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-wallet-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/wallet`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });
  async function request({ query = '', path = '/me', method = 'GET', authenticated = true } = {}) {
    const response = await fetch(`${base}${path}${query}`, { method,
      headers: authenticated ? { Cookie: `session=${signSessionToken(ids.user)}` } : {} });
    return { status: response.status, ...await response.json() };
  }
  await t.test('shows stored piastre balance, refund/payment details and references newest first', async (t) => {
    const s = walletFixture(t); const before = structuredClone({ wallets: s.wallets, transactions: s.transactions });
    const r = await request(); assert.equal(r.status, 200); assert.equal(r.data.wallet.balance, 40001);
    assert.equal(r.data.currency, 'EGP'); assert.equal(r.data.minorUnitFactor, 100);
    assert.deepEqual(r.data.transactions.map((item) => item.type), ['paymentDebit', 'refundCredit']);
    assert.equal(r.data.transactions[0].amount, 10000); assert.equal(r.data.transactions[0].balanceAfter, 40001);
    assert.deepEqual(r.data.transactions[0].related, { kind: 'payment', item: ids.term });
    assert.equal(r.data.transactions[0].createdAt, '2026-10-02T10:00:00.000Z'); assert.equal(r.data.nextCursor, null);
    assert.deepEqual({ wallets: s.wallets, transactions: s.transactions }, before); assert.deepEqual(s.writes, []);
    assert.equal(r.data.wallet.student, undefined); assert.equal(r.data.transactions[0].wallet, undefined);
  });
  await t.test('uses session ownership and one read snapshot for balance and history', async (t) => {
    const s = walletFixture(t); await request();
    assert.deepEqual(s.profileFilter, { user: ids.user }); assert.deepEqual(s.walletFilter, { student: ids.user });
    assert.deepEqual(s.historyFilter, { wallet: ids.template }); assert.equal(s.snapshots, 1);
    assert.deepEqual(s.snapshotOptions, { readConcern: { level: 'snapshot' }, readPreference: 'primary' });
    assert.equal(s.walletQuery.session, s.session); assert.equal(s.historyQuery.session, s.session);
    assert.deepEqual(s.historyQuery.sort, { createdAt: -1, _id: -1 }); assert.equal(s.historyQuery.limit, 21);
  });
  await t.test('paginates all history with equal dates without duplicates or omissions', async (t) => {
    const s = walletFixture(t); const entry = s.transactions[0];
    s.transactions = Array.from({ length: 45 }, (_, i) => ({ ...entry, _id: (i + 1).toString(16).padStart(24, '0') }));
    const seen = []; let cursor = ''; const counts = [];
    do {
      const r = await request({ query: cursor ? `?cursor=${cursor}` : '' }); assert.equal(r.status, 200);
      seen.push(...r.data.transactions.map((item) => item._id)); counts.push(r.data.transactions.length); cursor = r.data.nextCursor;
    } while (cursor);
    assert.deepEqual(counts, [20, 20, 5]); assert.equal(new Set(seen).size, 45);
    assert.deepEqual(seen, s.transactions.map((item) => item._id).sort().reverse()); assert.deepEqual(s.writes, []);
  });
  await t.test('older pages remain stable when a newer transaction arrives', async (t) => {
    const s = walletFixture(t); const entry = s.transactions[0];
    s.transactions = Array.from({ length: 22 }, (_, i) => ({ ...entry, _id: (i + 1).toString(16).padStart(24, '0'),
      createdAt: new Date(Date.UTC(2026, 9, i + 1)) }));
    const first = await request();
    s.transactions.push({ ...entry, _id: ids.other, createdAt: new Date('2026-11-01T10:00:00Z') });
    const second = await request({ query: `?cursor=${first.data.nextCursor}` });
    assert.equal(second.data.transactions.length, 2); assert.equal(second.data.nextCursor, null);
    assert.equal(second.data.transactions.some((item) => item._id === ids.other), false);
    const refreshed = await request(); assert.equal(refreshed.data.transactions[0]._id, ids.other);
  });
  await t.test('zero balance, missing related reference and empty ledger are valid', async (t) => {
    const s = walletFixture(t); s.wallets[0].balance = 0; s.transactions[0].related = null;
    const r = await request(); assert.equal(r.data.wallet.balance, 0); assert.equal(r.data.transactions[1].related, null);
    s.transactions = []; const empty = await request(); assert.deepEqual(empty.data.transactions, []); assert.equal(empty.data.nextCursor, null);
  });
  await t.test('missing wallet returns an unavailable state and does not create a wallet', async (t) => {
    const s = walletFixture(t); s.wallets = s.wallets.slice(1);
    const r = await request(); assert.equal(r.status, 200); assert.equal(r.data.wallet, null);
    assert.deepEqual(r.data.transactions, []); assert.equal(s.historyFilter, undefined); assert.deepEqual(s.writes, []);
  });
  await t.test('inactive enrollment still permits viewing owned money history', async (t) => {
    const s = walletFixture(t); s.profile.enrollmentStatus = 'inactive'; assert.equal((await request()).status, 200);
  });
  await t.test('authentication and deactivated accounts are enforced', async (t) => {
    const s = walletFixture(t);
    assert.equal((await request({ authenticated: false })).status, 401); s.active = false;
    assert.equal((await request()).status, 401); assert.equal(s.snapshots, 0);
  });
  for (const role of ['admin', 'coordinator', 'advisor']) await t.test(`rejects ${role} wallet access`, async (t) => {
    const s = walletFixture(t); s.role = role; assert.equal((await request()).status, 403); assert.equal(s.snapshots, 0);
  });
  await t.test('normal student and missing profile cannot read wallet', async (t) => {
    const s = walletFixture(t); s.profile.studentType = 'normal'; assert.equal((await request()).status, 403);
    s.profile = null; assert.equal((await request()).status, 404); assert.equal(s.snapshots, 0);
  });
  await t.test('service role guard rejects direct unauthorized callers', async () => {
    await assert.rejects(() => getMyWallet(null, { role: 'coordinator', id: ids.user }), { statusCode: 403 });
  });
  await t.test('rejects ownership filters, malformed and injectable cursors before reads', async (t) => {
    const s = walletFixture(t);
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    for (const query of ['?student=other', '?wallet=other', '?cursor=', '?cursor=bad', '?cursor[]=bad', '?cursor=one&cursor=two',
      `?cursor=${'a'.repeat(257)}`, `?cursor=${encode({ date: '2026-10-01', id: ids.other })}`,
      `?cursor=${encode(['bad-date', ids.other])}`, `?cursor=${encode(['2026-10-01T10:00:00.000Z', { $ne: null }])}`,
      `?cursor=${encode(['2026-10-01', ids.other])}`]) {
      assert.equal((await request({ query })).status, 400, query);
    }
    assert.equal(s.snapshots, 0);
  });
  await t.test('foreign cursor can only bound the signed-in student’s own history', async (t) => {
    const s = walletFixture(t);
    const cursor = Buffer.from(JSON.stringify(['2026-10-04T10:00:00.000Z', ids.other])).toString('base64url');
    const r = await request({ query: `?cursor=${cursor}` }); assert.equal(r.status, 200); assert.equal(r.data.transactions.length, 2);
    assert.equal(r.data.transactions.some((item) => item.amount === 999999), false); assert.equal(s.historyFilter.wallet, ids.template);
  });
  await t.test('exposes no wallet or ledger write routes or another-student view', async (t) => {
    const s = walletFixture(t);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await request({ method })).status, 404);
    assert.equal((await request({ path: `/${ids.other}` })).status, 404); assert.deepEqual(s.writes, []);
  });
});
