import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { SwapRequest } from '../src/models/SwapRequest.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { completionIds, alternateCsenEntry, mathEntry, swapCompletionFixture } from './helpers/swapCompletionFixture.js';

test('User story 37 completing an eligible open whole-schedule swap (isolated transactional mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-swap-completion-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });

  function requestFactory(state, { requestId = completionIds.request, authenticated = true } = {}) {
    return async () => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/schedules/me/swap-requests/${requestId}/complete`,
        { method: 'POST', headers: authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {} });
      return { status: response.status, ...await response.json() };
    };
  }

  function seatCounts(state) {
    return state.offerings[0].slots.map((slot) => slot.assignedCount);
  }

  await t.test('completing an eligible request exchanges groups, schedules and slots', async (t) => {
    const s = swapCompletionFixture(t);
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.equal(r.data.newGroupNumber, 1, 'claimant moves into the requester’s current group');
    assert.equal(r.data.previousGroupNumber, 2);
    assert.equal(r.data.request.status, 'completed');
    assert.deepEqual(s.schedule.entries, [alternateCsenEntry()], 'the claimant takes the requester’s slots');
    assert.equal(s.schedule.template, completionIds.requesterTemplate);
    assert.deepEqual(s.schedules[0].entries, [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }],
      'the requester takes the claimant’s slots');
    assert.equal(s.schedules[0].template, ids.template);
    assert.equal(s.profile.studyGroup, 1);
    assert.equal(s.profiles[0].studyGroup, 2);
    assert.equal(s.request.status, 'completed');
    assert.equal(s.transactions, 1);
    assert.equal(s.request.statusChangedBy, ids.user);
    assert.ok(s.request.statusChangedAt);
    assert.equal(s.request.completedWith, ids.user, 'the completing student is recorded for the history (#38)');
    assert.equal(s.request.newGroupNumber, 2, 'the requester moved into the completing student’s group');
    assert.deepEqual(seatCounts(s), [20, 12, 3, 2], 'seat totals survive the exchange');
    assert.equal(seatCounts(s)[0], 20, 'the full lecture seat is released before its new claim (release-first order)');
  });

  await t.test('the completing student\'s own open request is withdrawn with the swap', async (t) => {
    const s = swapCompletionFixture(t);
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    const withdrawal = SwapRequest.updateOne.mock.calls
      .map((call) => call.arguments).find(([, update]) => update.$set?.status === 'withdrawn');
    assert.ok(withdrawal, 'a withdrawal write was issued in the transaction');
    assert.equal(String(withdrawal[0].student), String(s.actor._id));
    assert.equal(withdrawal[0].status, 'open');
    assert.ok(withdrawal[2].session);
  });

  await t.test('registered subjects never change for either student', async (t) => {
    const s = swapCompletionFixture(t);
    await requestFactory(s)();
    for (const schedule of [s.schedule, s.schedules[0]]) {
      assert.deepEqual(schedule.entries.map((entry) => entry.offering), [ids.offering]);
    }
  });

  await t.test('completion after the swap deadline is rejected before any write', async (t) => {
    const s = swapCompletionFixture(t);
    s.term.swapDeadline = new Date(Date.now() - 60_000).toISOString();
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /deadline.*has passed/);
    assert.equal(s.transactions, 0);
    assert.equal(s.request.status, 'open');
    assert.deepEqual(s.schedule.entries, [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }]);
    assert.equal(s.profile.studyGroup, 2);
  });

  await t.test('closed, removed and other-term requests are rejected', async (t) => {
    const s = swapCompletionFixture(t);
    s.request.status = 'completed';
    assert.match((await requestFactory(s)()).error.message, /no longer open/);
    assert.equal(s.request.status, 'completed');

    const reopened = swapCompletionFixture(t);
    reopened.request.term = '100000000000000000000009';
    assert.match((await requestFactory(reopened)()).error.message, /no longer open or was removed/);

    const withdrawn = swapCompletionFixture(t);
    withdrawn.request.status = 'withdrawn';
    assert.equal((await requestFactory(withdrawn)()).status, 409);
  });

  await t.test('a viewer whose group is not among the desired groups is rejected', async (t) => {
    const s = swapCompletionFixture(t);
    s.request.desiredGroupNumbers = [1, 3];
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /no longer targets your study group/);
    assert.equal(s.request.status, 'open'); assert.equal(s.profile.studyGroup, 2);
    assert.equal(s.profiles[0].studyGroup, 1);
  });

  await t.test('requesters with a different subject set are rejected with no changes', async (t) => {
    const s = swapCompletionFixture(t);
    s.schedules[0].entries = [mathEntry()];
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /exactly the same subjects/);
    assert.deepEqual(s.schedule.entries, [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }]);
    assert.deepEqual(s.schedules[0].entries, [mathEntry()], 'the failing attempt leaves the odd schedule untouched');
    assert.equal(s.profile.studyGroup, 2);
  });

  await t.test('unprocessed schedules on either side are rejected', async (t) => {
    const s = swapCompletionFixture(t);
    s.schedules[0].processedAt = null;
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /requester’s schedule is not processed/);
    assert.deepEqual(seatCounts(s), [20, 12, 3, 2]);

    const viewerTarget = swapCompletionFixture(t);
    viewerTarget.schedule.processedAt = null;
    assert.equal((await requestFactory(viewerTarget)()).status, 400);
    assert.equal(viewerTarget.transactions, 0, 'the viewer precheck happens outside the transaction');
  });

  await t.test('no student may complete their own request', async (t) => {
    const s = swapCompletionFixture(t);
    s.request.student = ids.user;
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /own swap request/);
    assert.equal(s.request.status, 'open');
    assert.deepEqual(s.schedule.entries, [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }]);
  });

  await t.test('a failing seat claim aborts the exchange without partial updates', async (t) => {
    const s = swapCompletionFixture(t);
    s.claimFailure = true;
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /full or unavailable/);
    assert.deepEqual(seatCounts(s), [20, 12, 3, 2], 'released seats are restored by the transaction rollback');
    assert.deepEqual(s.schedule.entries, [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }]);
    assert.equal(s.schedules[0].template, completionIds.requesterTemplate, 'no schedule write persisted');
    assert.equal(s.profile.studyGroup, 2); assert.equal(s.profiles[0].studyGroup, 1);
    assert.equal(s.request.status, 'open');
  });

  await t.test('a concurrent completion by another student wins and the loser changes nothing', async (t) => {
    const s = swapCompletionFixture(t);
    s.completeSomeoneElseFirst = true; // the status-conditioned completion update loses the race
    const r = await requestFactory(s)();
    assert.equal(r.status, 409); assert.match(r.error.message, /completed by someone else/);
    assert.deepEqual(seatCounts(s), [20, 12, 3, 2]);
    assert.equal(s.profile.studyGroup, 2); assert.equal(s.request.status, 'open');
  });

  await t.test('repeating a completion is rejected and changes nothing', async (t) => {
    const s = swapCompletionFixture(t);
    assert.equal((await requestFactory(s)()).status, 200);
    const again = await requestFactory(s)();
    assert.equal(again.status, 409); assert.match(again.error.message, /no longer open/);
    assert.deepEqual(s.schedule.entries, [alternateCsenEntry()], 'the second attempt repeats no exchange');
    assert.equal(s.profile.studyGroup, 1); assert.equal(s.profiles[0].studyGroup, 2);
    assert.deepEqual(seatCounts(s), [20, 12, 3, 2]);
  });

  await t.test('authentication, roles and anonymity rules for completion', async (t) => {
    assert.equal((await requestFactory(swapCompletionFixture(t), { authenticated: false })()).status, 401);
    const unknownRequest = swapCompletionFixture(t);
    assert.equal((await requestFactory(unknownRequest, { requestId: '800000000000000000000zzz' })()).status, 400,
      'a malformed request id never reaches the service');
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const staff = swapCompletionFixture(t); staff.actor = { _id: ids.other, role };
      assert.equal((await requestFactory(staff)()).status, 403);
    }
    const advising = swapCompletionFixture(t);
    advising.profile.studentType = 'advising'; advising.profile.advisingReason = 'probation';
    assert.equal((await requestFactory(advising)()).status, 403);
    const body = JSON.stringify(await requestFactory(swapCompletionFixture(t))());
    assert.equal(body.includes('fullName'), false);
    assert.equal(body.includes('email'), false);
    assert.equal(body.includes(completionIds.requesterUser), false);
    assert.equal(body.includes('64-54321'), false);
  });
});
