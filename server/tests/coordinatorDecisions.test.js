import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { signSessionToken } from '../src/services/session.service.js';
import { graduationPlanFixture, ids } from './helpers/graduationPlanFixture.js';

const EXAM_ID = '690000000000000000000001';
const PLAN_ID = '64b000000000000000000001';

// A findOneAndUpdate query chain: populate() calls return the chain, lean() resolves the row.
const chain = (row) => { const q = { populate: () => q, lean: async () => row }; return q; };

test('Requirements 109 and 113 Coordinator decisions (isolated database mocks)', async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'coordinator-decisions-test-only-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  });
  async function request({ path, body, actor = ids.coordinator, authenticated = true }) {
    const headers = { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: `session=${signSessionToken(actor)}` } : {}) };
    const response = await fetch(base + path, { method: 'PATCH', headers, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }

  const kinds = [
    {
      name: 'exit-exam request (#109)', path: `/api/exit-exam-requests/${EXAM_ID}/decision`, model: ExitExamRequest,
      accept: 'approved', reject: 'rejected',
      row: (fields) => ({ _id: EXAM_ID, student: { _id: ids.student, fullName: 'Omar Khaled', email: 'o@x' },
        course: { _id: '650000000000000000000001', code: 'MATH 301', name: 'Maths' },
        requestedBy: { fullName: 'Amr Talaat', email: 'a@x' }, reason: 'Not offered', reasonType: 'notOffered',
        createdAt: new Date('2026-03-01'), __v: 1, ...fields }),
    },
    {
      name: 'graduation plan (#113)', path: `/api/graduation-plans/${PLAN_ID}/decision`, model: GraduationPlan,
      accept: 'accepted', reject: 'rejected',
      row: (fields) => ({ _id: PLAN_ID, student: { _id: ids.student, fullName: 'Omar Khaled' }, createdBy: { _id: ids.advisor },
        terms: [], __v: 1, ...fields }),
    },
  ];

  for (const kind of kinds) {
    await t.test(`${kind.name}: only Coordinators may decide`, async (t) => {
      graduationPlanFixture(t);
      const update = t.mock.method(kind.model, 'findOneAndUpdate', () => chain(null));
      const body = { decision: kind.accept, responseNote: 'ok', expectedVersion: 1 };
      assert.equal((await request({ path: kind.path, body, authenticated: false })).status, 401);
      for (const actor of [ids.advisor, ids.student]) assert.equal((await request({ path: kind.path, body, actor })).status, 403);
      assert.equal(update.mock.callCount(), 0);
    });

    await t.test(`${kind.name}: a response note and a valid decision are required`, async (t) => {
      graduationPlanFixture(t);
      const update = t.mock.method(kind.model, 'findOneAndUpdate', () => chain(null));
      const bad = [
        { decision: kind.accept, expectedVersion: 1 },
        { decision: kind.accept, responseNote: '   ', expectedVersion: 1 },
        { decision: kind.accept, responseNote: 'x'.repeat(1001), expectedVersion: 1 },
        { decision: 'maybe', responseNote: 'ok', expectedVersion: 1 },
        { decision: kind.accept, responseNote: 'ok' },
        { decision: kind.accept, responseNote: 'ok', expectedVersion: -1 },
        { decision: kind.accept, responseNote: 'ok', expectedVersion: 1, extra: true },
      ];
      for (const body of bad) assert.equal((await request({ path: kind.path, body })).status, 400, JSON.stringify(body).slice(0, 80));
      assert.equal(update.mock.callCount(), 0);
    });

    await t.test(`${kind.name}: a decision is stored with the note, only while undecided and at the loaded version`, async (t) => {
      graduationPlanFixture(t);
      const update = t.mock.method(kind.model, 'findOneAndUpdate', (filter, change) => chain(kind.row({
        ...change.$set, __v: 2, submittedAt: change.$set.submittedAt === undefined ? new Date('2026-03-01') : change.$set.submittedAt,
      })));
      const result = await request({ path: kind.path, body: { decision: kind.accept, responseNote: '  Looks right  ', expectedVersion: 1 } });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      const [filter, change] = update.mock.calls[0].arguments;
      assert.equal(String(filter._id), kind.path.split('/').at(-2));
      assert.equal(filter.__v, 1);
      assert.equal(filter.decision, null);
      assert.equal(change.$set.decision, kind.accept);
      assert.equal(change.$set.responseNote ?? change.$set.decisionNote, 'Looks right');
      assert.equal(String(change.$set.decidedBy), ids.coordinator);
    });

    await t.test(`${kind.name}: an already decided or changed request is a conflict, an unknown one is not found`, async (t) => {
      graduationPlanFixture(t);
      t.mock.method(kind.model, 'findOneAndUpdate', () => chain(null));
      const exists = t.mock.method(kind.model, 'exists', async () => ({ _id: 'x' }));
      const body = { decision: kind.reject, responseNote: 'no', expectedVersion: 0 };
      assert.equal((await request({ path: kind.path, body })).status, 409);
      exists.mock.mockImplementation(async () => null);
      assert.equal((await request({ path: kind.path, body })).status, 404);
    });
  }

  await t.test('an approved exit exam is reported as approved, a rejected one as rejected (#109)', async (t) => {
    graduationPlanFixture(t);
    t.mock.method(ExitExamRequest, 'findOneAndUpdate', (filter, change) => chain(kinds[0].row({ ...change.$set, __v: 2 })));
    for (const decision of ['approved', 'rejected']) {
      const result = await request({ path: kinds[0].path, body: { decision, responseNote: 'Because', expectedVersion: 1 } });
      assert.equal(result.body.data.request.status, decision);
      assert.equal(result.body.data.request.responseNote, 'Because');
    }
  });

  await t.test('accepting keeps a plan submitted; rejecting returns it to its Advisor as a draft (#113)', async (t) => {
    graduationPlanFixture(t);
    const update = t.mock.method(GraduationPlan, 'findOneAndUpdate', (filter, change) => chain(kinds[1].row({
      submittedAt: new Date('2026-03-01'), ...change.$set, __v: 2,
    })));
    const accepted = await request({ path: kinds[1].path, body: { decision: 'accepted', responseNote: 'Fine', expectedVersion: 1 } });
    assert.equal(accepted.status, 200);
    assert.equal('submittedAt' in update.mock.calls[0].arguments[1].$set, false);
    assert.equal(accepted.body.data.plan.decision, 'accepted');
    assert.notEqual(accepted.body.data.plan.submittedAt, null);
    assert.equal(update.mock.calls[0].arguments[1].$push.decisionHistory.decision, 'accepted');

    const rejected = await request({ path: kinds[1].path, body: { decision: 'rejected', responseNote: 'Move MATH 301', expectedVersion: 1 } });
    assert.equal(rejected.status, 200);
    const change = update.mock.calls[1].arguments[1];
    assert.equal(change.$set.submittedAt, null);
    assert.equal(change.$push.decisionHistory.note, 'Move MATH 301');
    assert.equal(rejected.body.data.plan.submittedAt, null);
    assert.equal(rejected.body.data.plan.decisionNote, 'Move MATH 301');
  });
});
