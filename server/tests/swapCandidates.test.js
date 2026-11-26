import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids as baseIds } from './helpers/templateFixture.js';
import { candidateIds, mathEntry, duplicateCsenEntry, swapCandidatesFixture } from './helpers/swapCandidatesFixture.js';

test('User story 36 eligible open swap requests (isolated database mocks)', async (t) => {
  const secret = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-swap-candidates-test-secret';
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
  });

  function requestFactory(state, { query = '', authenticated = true } = {}) {
    return async () => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/schedules/me/swap-requests${query}`,
        { method: 'GET', headers: authenticated ? { Cookie: `session=${signSessionToken(state.actor._id)}` } : {} });
      return { status: response.status, ...await response.json() };
    };
  }

  await t.test('lists open requests whose requester desires my group and shares my exact subjects', async (t) => {
    const s = swapCandidatesFixture(t);
    const r = await requestFactory(s)();
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.requests.map((request) => request.id), ['800000000000000000000001'],
      'own, closed, other-group, other-term requests and requesters with other subjects are excluded');
    assert.equal(r.data.currentGroup, s.profile.studyGroup);
    assert.deepEqual(r.data.currentSchedule.courses.map((course) => course.code), ['CSEN 102']);
    assert.equal(r.data.currentSchedule.student, undefined);
    const [request] = r.data.requests;
    assert.equal(request.currentGroupNumber, 1);
    assert.deepEqual(request.desiredGroupNumbers, [2, 5]);
    assert.equal(request.schedule.complete, true);
    assert.equal(request.schedule.totalCreditHours, 4);
    assert.deepEqual(request.schedule.courses[0].code, 'CSEN 102');
    assert.equal(request.schedule.courses[0].groups.length, 2, 'complete processed schedule details');
    assert.equal(r.data.message, '');
  });

  await t.test('excludes closed requests and the viewer’s own request', async (t) => {
    const s = swapCandidatesFixture(t);
    s.requestFor('800000000000000000000001').status = 'completed';
    const r = await requestFactory(s)();
    assert.deepEqual(r.data.requests, []);
    assert.match(r.data.message, /Check again after more students submit/);
  });

  await t.test('excludes requesters whose course-code set differs', async (t) => {
    const s = swapCandidatesFixture(t);
    s.scheduleFor(candidateIds.requester).entries = [mathEntry()];
    const r = await requestFactory(s)();
    assert.equal(r.status, 200); assert.deepEqual(r.data.requests, []);
    assert.match(r.data.message, /exact subjects/);
  });

  await t.test('code-set order does not matter and duplicate codes are normalized', async (t) => {
    const s = swapCandidatesFixture(t);
    s.schedule.entries = [...s.schedule.entries, mathEntry()]; // viewer: CSEN, MATH
    const requesterSchedule = s.scheduleFor(candidateIds.requester);
    requesterSchedule.entries = [mathEntry(), s.schedule.entries[0]]; // requester reversed
    const ordered = await requestFactory(s)();
    assert.equal(ordered.data.requests.length, 1);
    assert.deepEqual(ordered.data.requests[0].schedule.courses.map((course) => course.code).sort(), ['CSEN 102', 'MATH 103']);

    requesterSchedule.entries = [s.schedule.entries[0], duplicateCsenEntry()]; // duplicated CSEN code
    s.schedule.entries = [csenOnly()]; // viewer back to CSEN only
    const duplicated = await requestFactory(s)();
    assert.equal(duplicated.data.requests.length, 1, 'duplicate course codes do not break the normalized match');
    assert.equal(duplicated.data.requests[0].schedule.complete, true);
  });

  await t.test('excludes unprocessed requester and unprocessed viewer schedules', async (t) => {
    const s = swapCandidatesFixture(t);
    s.scheduleFor(candidateIds.requester).processedAt = null;
    assert.deepEqual((await requestFactory(s)()).data.requests, []);

    const viewerTarget = swapCandidatesFixture(t);
    viewerTarget.schedule.processedAt = null;
    const r = await requestFactory(viewerTarget)();
    assert.equal(r.status, 200); assert.deepEqual(r.data.requests, []);
    assert.match(r.data.message, /assigned schedule/);
  });

  await t.test('no eligible requests returns a successful empty list with guidance', async (t) => {
    const s = swapCandidatesFixture(t); s.requests = [];
    const r = await requestFactory(s)();
    assert.equal(r.status, 200); assert.deepEqual(r.data.requests, []);
    assert.match(r.data.message, /Check again after more students submit/);
  });

  await t.test('never reveals requester identity fields in the response', async (t) => {
    const s = swapCandidatesFixture(t);
    s.requestFor('800000000000000000000002').desiredGroupNumbers = [2];
    const r = await requestFactory(s)();
    assert.equal(r.data.requests.length, 2, 'both matching requests come back, anonymously');
    for (const request of r.data.requests) {
      assert.deepEqual(Object.keys(request).sort(), ['currentGroupNumber', 'desiredGroupNumbers', 'id', 'schedule']);
      assert.deepEqual(Object.keys(request.schedule).sort(), ['complete', 'courses', 'daysOff', 'totalCreditHours']);
    }
    const body = JSON.stringify(r.data);
    assert.equal(body.includes('fullName'), false);
    assert.equal(body.includes('email'), false);
    assert.equal(body.includes('studentId'), false);
    assert.equal(body.includes(candidateIds.requester), false);
  });

  await t.test('without a configured term the view explains it', async (t) => {
    const s = swapCandidatesFixture(t); s.term = null;
    const r = await requestFactory(s)();
    assert.equal(r.status, 200); assert.equal(r.data.term, null);
    assert.match(r.data.message, /No academic term/);
  });

  await t.test('authentication, roles and unknown filters follow the existing rules', async (t) => {
    const s = swapCandidatesFixture(t);
    assert.equal((await requestFactory(s, { authenticated: false })()).status, 401);
    s.profile.studentType = 'advising'; s.profile.advisingReason = 'probation';
    assert.equal((await requestFactory(s)()).status, 403);
    for (const role of ['advisor', 'coordinator', 'admin']) {
      const staff = swapCandidatesFixture(t); staff.actor = { _id: baseIds.other, role };
      assert.equal((await requestFactory(staff)()).status, 403);
    }
    const filtered = swapCandidatesFixture(t);
    assert.equal((await requestFactory(filtered, { query: '?group=2' })()).status, 400);
  });

  function csenOnly() {
    return { offering: baseIds.offering, lectureSlot: baseIds.lecture, tutorialSlot: baseIds.tutorial };
  }
});
