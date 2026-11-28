import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { DeferredCharge } from '../src/models/DeferredCharge.js';
import { ExtraHoursPayment } from '../src/models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursReversal } from '../src/models/ExtraHoursReversal.js';
import { getExtraHoursRequest, listExtraHoursRequests } from '../src/services/extraHoursRequestList.service.js';
import { listRequests } from '../src/services/slotChangeList.service.js';
import { listRemovalRequests } from '../src/services/mandatoryRemovalList.service.js';
import { signSessionToken } from '../src/services/session.service.js';
import * as slotChangeListController from '../src/controllers/slotChangeList.controller.js';
import * as removalListController from '../src/controllers/mandatoryRemovalList.controller.js';
import { searchRequests as searchExtraHours } from '../src/controllers/extraHours.controller.js';
import { matchEveryWord, searchPatterns } from '../src/utils/search.js';

// Isolated tests for #44 (search slot-change requests) and #66 (search mandatory-course removal requests).
// Every model call is mocked; nothing touches a database.

const ids = {
  student: '400000000000000000000041', otherStudent: '400000000000000000000042',
  advisor: '400000000000000000000043', coordinator: '400000000000000000000044',
  course: '500000000000000000000041', offering: '600000000000000000000041',
  request: '700000000000000000000041', removal: '700000000000000000000042',
};

// A chainable Mongoose query that resolves `.lean()` (or await) to `value`.
function chain(value) {
  const query = {
    select: () => query, sort: () => query, skip: () => query, limit: () => query, populate: () => query, session: () => query,
    lean: async () => structuredClone(value),
    then: (resolve, reject) => Promise.resolve(structuredClone(value)).then(resolve, reject),
  };
  return query;
}

// Matches a mocked filter against plain documents, enough for the conditions the searches build.
const regexMatches = (condition, value) => condition instanceof RegExp && condition.test(value ?? '');
function matchingDocs(docs, filter) {
  return docs.filter((doc) => Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some((part) => matchingDocs([doc], part).length);
    if (key === '$and') return condition.every((part) => matchingDocs([doc], part).length);
    if (condition instanceof RegExp) return regexMatches(condition, doc[key]);
    if (condition?.$in) return condition.$in.map(String).includes(String(doc[key]));
    if (condition?.$ne === null) return doc[key] != null;
    if (condition === null) return doc[key] == null;
    return String(doc[key]) === String(condition);
  }));
}

function mockDirectory(t) {
  const profiles = [
    { user: ids.student, studentId: '64-12345', studentType: 'advising', currentAdvisor: ids.advisor },
    { user: ids.otherStudent, studentId: '61-305', studentType: 'advising', currentAdvisor: null },
  ];
  const users = [
    { _id: ids.student, role: 'student', fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
    { _id: ids.otherStudent, role: 'student', fullName: 'Salma Adel', email: 'salma.adel@student.guc.edu.eg' },
    { _id: ids.advisor, role: 'advisor', fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
  ];
  const courses = [{ _id: ids.course, code: 'CSEN 301', name: 'Data Structures' }];
  t.mock.method(StudentProfile, 'find', (filter) => chain(matchingDocs(profiles, filter)));
  t.mock.method(User, 'find', (filter) => chain(matchingDocs(users, filter)));
  t.mock.method(Course, 'find', (filter) => chain(matchingDocs(courses, filter)));
  t.mock.method(CourseOffering, 'find', (filter) => chain(matchingDocs([{ _id: ids.offering, course: ids.course }], filter)));
}

// Captures the query the list ran so the test can assert on it.
function mockList(t, Model, items, distinctIds = []) {
  const seen = {};
  t.mock.method(Model, 'countDocuments', async (query) => { seen.query = query; return items.length; });
  t.mock.method(Model, 'find', (query) => { seen.listQuery = query; return chain(items); });
  t.mock.method(Model, 'distinct', async () => distinctIds);
  return seen;
}

// Fake req/res for controller validation.
async function callController(handler, query, user = { id: ids.coordinator, role: 'coordinator' }) {
  const res = { headers: {}, set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ query, params: {}, user }, res);
  return res;
}

test('search helper', async (t) => {
  await t.test('splits the query into case-insensitive words with regex characters escaped', () => {
    const patterns = searchPatterns('  csen (301)  ');
    assert.equal(patterns.length, 2);
    assert.ok(patterns[0].test('CSEN 301'));
    assert.ok(patterns[1].test('(301)'));
    assert.equal(patterns[1].test('301'), false);
  });

  await t.test('an empty query adds no condition and every word must match', async () => {
    assert.equal(await matchEveryWord('   ', () => ({})), null);
    const result = await matchEveryWord('omar 64', (pattern) => ({ word: pattern.source }));
    assert.deepEqual(result, { $and: [{ word: 'omar' }, { word: '64' }] });
  });
});

test('Story 85 Coordinator search by university student ID', async (t) => {
  const coordinator = { id: ids.coordinator, role: 'coordinator' };
  mockDirectory(t);
  const rows = Array.from({ length: 22 }, (_, index) => ({
    _id: `request-${index}`, student: index === 21 ? ids.otherStudent : ids.student,
    createdAt: new Date(Date.UTC(2026, 10, index + 1)), items: [], totalHours: 2, totalAmount: 160000,
    requestedBy: ids.advisor, settlementOption: index === 20 ? 'payNow' : null,
    decision: index === 20 ? 'approved' : null,
    withdrawnAt: index === 19 ? new Date() : null,
  }));
  const matching = (filter) => matchingDocs(rows, filter).sort((a, b) => b.createdAt - a.createdAt);
  t.mock.method(ExtraHoursRequest, 'distinct', async () => [ids.advisor]);
  t.mock.method(ExtraHoursRequest, 'countDocuments', async (filter) => matching(filter).length);
  t.mock.method(ExtraHoursRequest, 'find', (filter) => {
    let start = 0;
    let limit = rows.length;
    const query = {
      select: () => query, sort: () => query, populate: () => query,
      skip: (value) => { start = value; return query; },
      limit: (value) => { limit = value; return query; },
      lean: async () => matching(filter).slice(start, start + limit).map((row) => ({ ...row,
        student: { _id: row.student, fullName: row.student === ids.student ? 'Omar Khaled' : 'Salma Adel' },
        requestedBy: { _id: row.requestedBy, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' } })),
    };
    return query;
  });
  const payments = [{ request: 'request-20', status: 'succeeded' }];
  t.mock.method(ExtraHoursPayment, 'find', (filter) => chain(matchingDocs(payments, filter)));
  t.mock.method(DeferredCharge, 'find', () => chain([]));
  t.mock.method(ExtraHoursReversal, 'find', () => chain([]));

  const response = await callController(searchExtraHours, { search: ' 64-12345 ' }, coordinator);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  const first = response.body.data;
  assert.equal(first.total, 21);
  assert.equal(first.pages, 2);
  assert.equal(first.items.length, 20);
  assert.ok(first.items.every(({ student }) => student.studentId === '64-12345'));
  assert.equal(first.items[0].status, 'Paid');
  assert.equal(first.items[1].status, 'Withdrawn');
  const second = await listExtraHoursRequests({ search: '12345', page: 2 }, coordinator);
  assert.deepEqual(second.items.map(({ id }) => id), ['request-0']);
  assert.equal((await listExtraHoursRequests({ search: '', page: 1 }, coordinator)).total, 22);
  for (const search of ['.*', ids.student, 'Omar']) {
    assert.equal((await listExtraHoursRequests({ search, page: 1 }, coordinator)).total, 0);
  }
  for (const role of ['admin', 'advisor', 'student']) {
    await assert.rejects(listExtraHoursRequests({ search: '', page: 1 }, { role }), { statusCode: 403 });
  }
  for (const query of [{ search: ['64', '61'] }, { search: 'a'.repeat(101) }, { page: '0' }, { page: '1e2' }, { student: ids.student }]) {
    await assert.rejects(callController(searchExtraHours, query, coordinator), { statusCode: 400 });
  }

  const reviewed = rows[20];
  reviewed.eligibility = { allowanceHours: 30, graduatingWithinYear: false };
  reviewed.items = [{ course: { _id: ids.course, code: 'CSEN 301', name: 'Data Structures' },
    hours: 2, kind: 'new', unitPrice: 80000, subtotal: 160000 }];
  reviewed.decisionNote = 'Approved two extra hours.';
  reviewed.decidedBy = { fullName: 'Mona Saleh' };
  reviewed.decidedAt = new Date('2026-11-22T07:00:00Z');
  const combined = { search: '12345', advisor: ids.advisor, decision: 'approved', settlementOption: 'payNow', settlementStatus: 'paid' };
  const result = (await callController(searchExtraHours, combined)).body.data;
  assert.equal(result.total, 1);
  assert.deepEqual(result.options.advisors, [{ id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' }]);
  const [item] = result.items;
  assert.equal(item.advisor, 'Amr Talaat');
  assert.equal(item.student.fullName, 'Omar Khaled');
  assert.equal(item.submittedAt.toISOString(), reviewed.createdAt.toISOString());
  assert.deepEqual(item.eligibility, reviewed.eligibility);
  assert.equal(item.items[0].name, 'Data Structures');
  assert.equal(item.items[0].hours, 2);
  assert.equal(item.items[0].unitPrice, 80000);
  assert.equal(item.items[0].subtotal, 160000);
  assert.equal(item.decisionNote, reviewed.decisionNote);
  assert.equal(item.decidedBy, 'Mona Saleh');
  assert.equal(item.settlementOption, 'payNow');
  assert.equal(item.settlementStatus, 'Paid');
  for (const filter of [{ search: '61-305' }, { advisor: ids.coordinator }, { decision: 'rejected' },
    { settlementOption: 'deferred' }, { settlementStatus: 'refunded' }]) {
    const empty = (await callController(searchExtraHours, { ...combined, ...filter })).body.data;
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.options, result.options);
  }
  for (const query of [{ advisor: 'invalid' }, { decision: 'paid' }, { settlementOption: 'wallet' },
    { settlementStatus: ['paid', 'failed'] }]) {
    await assert.rejects(callController(searchExtraHours, query), { statusCode: 400 });
  }

  const withdrawn = (await callController(searchExtraHours, { decision: 'withdrawn' })).body.data;
  assert.deepEqual(withdrawn.items.map(({ id }) => id), ['request-19']);
  const pending = (await callController(searchExtraHours, { decision: 'pending', settlementOption: 'unchosen' })).body.data;
  assert.equal(pending.total, 20);

  // The newest request is unpaid. It must not occupy a result slot or affect the paid page count.
  for (const row of rows.slice(0, 21)) {
    Object.assign(row, { decision: 'approved', settlementOption: 'payNow', withdrawnAt: null });
    if (row !== reviewed) payments.push({ request: row._id, status: 'succeeded' });
  }
  const paidPage = (await callController(searchExtraHours, { settlementStatus: 'paid', page: '2' })).body.data;
  assert.equal(paidPage.total, 21);
  assert.equal(paidPage.pages, 2);
  assert.deepEqual(paidPage.items.map(({ id }) => id), ['request-0']);
});

test('User story 44 search advising-student slot-change requests', async (t) => {
  const coordinator = { id: ids.coordinator, role: 'coordinator' };
  const listed = [{ _id: ids.request, student: { _id: ids.student, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
    advisor: null, offering: { _id: ids.offering, course: { _id: ids.course, code: 'CSEN 301', name: 'Data Structures' }, slots: [] },
    slotType: 'lecture', status: 'pending', createdAt: new Date('2026-11-01T10:00:00Z') }];

  await t.test('a student ID finds that student\'s requests', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, SlotChangeRequest, listed);
    const result = await listRequests({ page: 1, search: '64-12345' }, coordinator);
    const [word] = seen.query.$and;
    assert.deepEqual(word.$or[0].student.$in.map(String), [ids.student]);
    assert.deepEqual(word.$or[1].offering.$in, []);
    assert.equal(result.total, 1);
    assert.equal(result.items[0].student.fullName, 'Omar Khaled');
  });

  await t.test('a student name, in any order and case, finds the student', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, SlotChangeRequest, listed);
    await listRequests({ page: 1, search: 'KHALED omar' }, coordinator);
    assert.equal(seen.query.$and.length, 2);
    for (const word of seen.query.$and) assert.deepEqual(word.$or[0].student.$in.map(String), [ids.student]);
  });

  await t.test('a course code finds requests for that course\'s offerings', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, SlotChangeRequest, listed);
    await listRequests({ page: 1, search: 'csen' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[1].offering.$in.map(String), [ids.offering]);
  });

  await t.test('search combines with the filters and an Advisor\'s own students', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, SlotChangeRequest, []);
    await listRequests({ page: 1, search: 'omar', status: 'pending' }, { id: ids.advisor, role: 'advisor' });
    assert.equal(seen.query.status, 'pending');
    assert.deepEqual(seen.query.student.$in.map(String), [ids.student]);
    assert.equal(seen.query.$and.length, 1);
  });

  await t.test('no search keeps the plain list', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, SlotChangeRequest, []);
    await listRequests({ page: 1, search: '' }, coordinator);
    assert.deepEqual(seen.query, {});
  });

  await t.test('the controller accepts search and rejects a too-long or repeated one', async (t) => {
    mockDirectory(t);
    mockList(t, SlotChangeRequest, []);
    const ok = await callController(slotChangeListController.listRequests, { search: 'omar' });
    assert.equal(ok.body.ok, true);
    await assert.rejects(callController(slotChangeListController.listRequests, { search: 'x'.repeat(101) }), /at most 100 characters/);
    await assert.rejects(callController(slotChangeListController.listRequests, { search: ['a', 'b'] }), /single value/);
  });
});

test('User stories 65–68 Coordinator removal request directory', async (t) => {
  const coordinator = { id: ids.coordinator, role: 'coordinator' };
  const removals = [
    { _id: ids.removal, student: { _id: ids.student, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
      course: { _id: ids.course, code: 'CSEN 301', name: 'Data Structures' }, term: { academicYear: '2026/2027', season: 'winter' },
      requestedBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
      reasonType: 'makeup1', decision: null, createdAt: new Date('2026-11-02T10:00:00Z') },
    { _id: '700000000000000000000043', student: { _id: ids.otherStudent, fullName: 'Salma Adel' },
      course: { _id: ids.course, code: 'CSEN 301', name: 'Data Structures' }, term: null,
      requestedBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
      reasonType: 'completedHours', decision: 'rejected', createdAt: new Date('2026-11-01T10:00:00Z') },
  ];

  await t.test('the Coordinator lists every request with its derived status', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, removals);
    const result = await listRemovalRequests({ page: 1 }, coordinator);
    assert.deepEqual(seen.query, {});
    assert.equal(result.total, 2);
    assert.deepEqual(result.items.map((item) => item.status), ['pending', 'rejected']);
    assert.equal(result.items[0].student.studentId, '64-12345');
    assert.equal(result.items[0].student.email, 'omar.khaled@student.guc.edu.eg');
    assert.equal(result.items[0].advisor.email, 'amr.talaat@guc.edu.eg');
    assert.equal(result.items[0].course.code, 'CSEN 301');
  });

  await t.test('a student ID matches the student', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: '61-305' }, coordinator);
    const [word] = seen.query.$and;
    assert.deepEqual(word.$or[0].student.$in.map(String), [ids.otherStudent]);
    assert.deepEqual(word.$or[1].course.$in, []);
    assert.deepEqual(word.$or[2].student.$in, []);
  });

  await t.test('a course code matches the course', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'CSEN 301' }, coordinator);
    assert.equal(seen.query.$and.length, 2);
    assert.deepEqual(seen.query.$and[0].$or[1].course.$in.map(String), [ids.course]);
  });

  await t.test('the student\'s GUC email matches the student', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'salma.adel@student.guc.edu.eg' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[2].student.$in.map(String), [ids.otherStudent]);
    await listRemovalRequests({ page: 1, search: 'omar.khaled' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[2].student.$in.map(String), [ids.student]);
  });

  await t.test('the requesting Advisor\'s name matches their requests', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    for (const search of ['talaat', 'Amr Talaat']) {
      await listRemovalRequests({ page: 1, search }, coordinator);
      for (const word of seen.query.$and) assert.deepEqual(word.$or[3].requestedBy.$in.map(String), [ids.advisor]);
    }
  });

  await t.test('the requesting Advisor\'s GUC email matches their requests', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'amr.talaat@guc.edu.eg' }, coordinator);
    const [word] = seen.query.$and;
    assert.deepEqual(word.$or.map((part) => Object.values(part)[0].$in.length), [0, 0, 0, 1]);
    assert.deepEqual(word.$or[3].requestedBy.$in.map(String), [ids.advisor]);
  });

  await t.test('a student\'s email never matches an Advisor', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'omar.khaled@student.guc.edu.eg' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[3].requestedBy.$in, []);
  });

  await t.test('part of a student\'s email (e.g. their first name) matches only through the email', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'Omar' }, coordinator);
    const [word] = seen.query.$and;
    assert.deepEqual(word.$or.map((part) => Object.values(part)[0].$in.length), [0, 0, 1, 0]);
    assert.deepEqual(word.$or[2].student.$in.map(String), [ids.student]);
  });

  await t.test('only Coordinators may list removal requests', async () => {
    for (const role of ['advisor', 'admin', 'student']) {
      await assert.rejects(listRemovalRequests({ page: 1 }, { id: ids.advisor, role }), /Only Coordinators/);
    }
  });

  await t.test('filters by requesting Advisor, derived status and Cairo dates before counting and paging', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, [], [ids.advisor]);
    const result = await callController(removalListController.listRemovalRequests, {
      page: '2', search: '64-12345', advisor: ids.advisor, status: 'pending', from: '2026-04-24', to: '2026-04-24',
    });
    assert.deepEqual(seen.listQuery, seen.query);
    assert.equal(seen.query.requestedBy, ids.advisor);
    assert.equal(seen.query.decision, null);
    assert.deepEqual(seen.query.createdAt, { $gte: new Date('2026-04-23T22:00:00Z'), $lt: new Date('2026-04-24T21:00:00Z') });
    assert.deepEqual(seen.query.$and[0].$or[0].student.$in, [ids.student]);
    assert.equal(result.body.data.page, 2);
    assert.deepEqual(result.body.data.options.advisors, [
      { id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
    ]);
    for (const status of ['approved', 'rejected']) {
      await listRemovalRequests({ status, to: '2026-11-02' }, coordinator);
      assert.deepEqual(seen.query, { decision: status, createdAt: { $lt: new Date('2026-11-02T22:00:00Z') } });
    }
  });

  await t.test('the controller validates the query and never caches the list', async (t) => {
    mockDirectory(t);
    mockList(t, MandatoryCourseRemovalRequest, []);
    const ok = await callController(removalListController.listRemovalRequests, { search: 'csen', page: '1' });
    assert.equal(ok.body.ok, true);
    assert.equal(ok.headers['Cache-Control'], 'no-store');
    await assert.rejects(callController(removalListController.listRemovalRequests, { student: ids.student }), /Search removal requests/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { advisor: 'invalid' }), /valid Advisor/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { status: 'withdrawn' }), /status is not valid/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { status: ['approved', 'pending'] }), /single value/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { to: '2026-02-30' }), /valid submission dates/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { from: '2026-11-03', to: '2026-11-02' }), /start date/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { page: '0' }), /page number/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { search: 'x'.repeat(101) }), /at most 100/);
  });

  await t.test('opens the selected request and its decision through the Coordinator-only route', async (t) => {
    mockDirectory(t);
    process.env.JWT_SECRET ??= 'isolated-removal-directory-test-secret';
    t.mock.method(User, 'findById', (id) => chain({ _id: id, isActive: true, role: id === ids.coordinator ? 'coordinator' : 'advisor' }));
    const pending = { ...removals[0], reasonType: 'restrictedPair', reasonCategory: 'deferral', reason: 'Both courses are mandatory.',
      conflictingCourse: { code: 'MATH 301', name: 'Mathematics' } };
    const decided = { ...removals[1], reasonType: undefined, reasonCategory: 'deferral', reason: 'Original removal reason.',
      decidedBy: { fullName: 'Test Coordinator', passwordHash: 'private' }, decidedAt: new Date('2026-11-03T10:00:00Z'), decisionNote: 'Keep this course mandatory.' };
    const findDetails = t.mock.method(MandatoryCourseRemovalRequest, 'findById', (id) =>
      chain([pending, decided].find((request) => request._id === id) ?? null));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await once(server, 'listening');
    const get = (path, userId) => fetch(`http://127.0.0.1:${server.address().port}/api/mandatory-course-removals/${path}`, {
      headers: userId ? { Cookie: `session=${signSessionToken(userId)}` } : {},
    });

    assert.equal((await get(pending._id)).status, 401);
    assert.equal((await get(pending._id, ids.advisor)).status, 403);
    assert.equal((await get('invalid', ids.coordinator)).status, 400);
    assert.equal((await get(`${pending._id}?student=other`, ids.coordinator)).status, 400);
    assert.equal(findDetails.mock.callCount(), 0);
    assert.equal((await get(ids.request, ids.coordinator)).status, 404);

    const response = await get(pending._id, ids.coordinator);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { data } = await response.json();
    assert.equal(data.id, pending._id);
    assert.equal(data.student.studentId, '64-12345');
    assert.equal(data.reason, pending.reason);
    assert.equal(data.status, 'pending');
    assert.deepEqual(data.conflictingCourse, pending.conflictingCourse);
    assert.equal(data.decidedAt, null);

    const history = await (await get(decided._id, ids.coordinator)).json();
    assert.equal(history.data.status, 'rejected');
    assert.equal(history.data.reasonType, null);
    assert.equal(history.data.reasonCategory, 'deferral');
    assert.equal(history.data.decidedBy, 'Test Coordinator');
    assert.equal(history.data.decidedAt, '2026-11-03T10:00:00.000Z');
    assert.equal(history.data.decisionNote, decided.decisionNote);
  });
});

test('Story 86 one extra-hours request by id, for its details page', async (t) => {
  const coordinator = { id: ids.coordinator, role: 'coordinator' };
  const row = { _id: 'request-1', createdAt: new Date('2026-11-01'), items: [], totalHours: 2, totalAmount: 160000,
    student: { _id: ids.student, fullName: 'Omar Khaled' }, requestedBy: { _id: ids.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
    decision: null, withdrawnAt: null };
  t.mock.method(ExtraHoursRequest, 'findById', (id) => {
    const query = { populate: () => query, lean: async () => (id === row._id ? row : null) };
    return query;
  });
  t.mock.method(StudentProfile, 'findOne', () => chain({ user: ids.student, studentId: '64-12345' }));
  t.mock.method(ExtraHoursPayment, 'find', () => chain([]));
  t.mock.method(DeferredCharge, 'find', () => chain([]));
  t.mock.method(ExtraHoursReversal, 'find', () => chain([]));

  const { request } = await getExtraHoursRequest('request-1', coordinator);
  assert.equal(request.id, 'request-1');
  assert.deepEqual(request.student, { fullName: 'Omar Khaled', studentId: '64-12345' });
  assert.equal(request.decision, 'pending');
  await assert.rejects(getExtraHoursRequest('missing', coordinator), { statusCode: 404 });
  for (const role of ['admin', 'advisor', 'student']) {
    await assert.rejects(getExtraHoursRequest('request-1', { role }), { statusCode: 403 });
  }
});
