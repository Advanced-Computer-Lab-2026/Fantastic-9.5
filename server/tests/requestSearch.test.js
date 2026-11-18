import { test } from 'node:test';
import assert from 'node:assert/strict';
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
import { listExtraHoursRequests } from '../src/services/extraHoursRequestList.service.js';
import { listRequests } from '../src/services/slotChangeList.service.js';
import { listRemovalRequests } from '../src/services/mandatoryRemovalList.service.js';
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
function mockList(t, Model, items) {
  const seen = {};
  t.mock.method(Model, 'countDocuments', async (query) => { seen.query = query; return items.length; });
  t.mock.method(Model, 'find', () => chain(items));
  t.mock.method(Model, 'distinct', async () => []);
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
    decision: index === 20 ? 'approved' : null,
    withdrawnAt: index === 19 ? new Date() : null,
  }));
  const matching = (filter) => matchingDocs(rows, filter).sort((a, b) => b.createdAt - a.createdAt);
  t.mock.method(ExtraHoursRequest, 'countDocuments', async (filter) => matching(filter).length);
  t.mock.method(ExtraHoursRequest, 'find', (filter) => {
    let start = 0;
    let limit = 20;
    const query = {
      sort: () => query, populate: () => query,
      skip: (value) => { start = value; return query; },
      limit: (value) => { limit = value; return query; },
      lean: async () => matching(filter).slice(start, start + limit).map((row) => ({ ...row,
        student: { _id: row.student, fullName: row.student === ids.student ? 'Omar Khaled' : 'Salma Adel' } })),
    };
    return query;
  });
  t.mock.method(ExtraHoursPayment, 'find', () => chain([{ request: 'request-20', status: 'succeeded' }]));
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

test('User story 66 search mandatory-course removal requests', async (t) => {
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
    assert.deepEqual(word.$or[2].requestedBy.$in, []);
  });

  await t.test('a course code matches the course', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'CSEN 301' }, coordinator);
    assert.equal(seen.query.$and.length, 2);
    assert.deepEqual(seen.query.$and[0].$or[1].course.$in.map(String), [ids.course]);
  });

  await t.test('the Advisor\'s name or GUC email matches the requesting Advisor', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'talaat' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[2].requestedBy.$in.map(String), [ids.advisor]);
    await listRemovalRequests({ page: 1, search: 'amr.talaat@guc.edu.eg' }, coordinator);
    assert.deepEqual(seen.query.$and[0].$or[2].requestedBy.$in.map(String), [ids.advisor]);
  });

  await t.test('a student\'s name is not an Advisor match', async (t) => {
    mockDirectory(t);
    const seen = mockList(t, MandatoryCourseRemovalRequest, []);
    await listRemovalRequests({ page: 1, search: 'Omar' }, coordinator);
    const [word] = seen.query.$and;
    assert.deepEqual(word.$or.map((part) => Object.values(part)[0].$in.length), [0, 0, 0]);
  });

  await t.test('only Coordinators may list removal requests', async () => {
    for (const role of ['advisor', 'admin', 'student']) {
      await assert.rejects(listRemovalRequests({ page: 1 }, { id: ids.advisor, role }), /Only Coordinators/);
    }
  });

  await t.test('the controller validates the query and never caches the list', async (t) => {
    mockDirectory(t);
    mockList(t, MandatoryCourseRemovalRequest, []);
    const ok = await callController(removalListController.listRemovalRequests, { search: 'csen', page: '1' });
    assert.equal(ok.body.ok, true);
    assert.equal(ok.headers['Cache-Control'], 'no-store');
    await assert.rejects(callController(removalListController.listRemovalRequests, { status: 'pending' }), /Search removal requests/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { page: '0' }), /page number/);
    await assert.rejects(callController(removalListController.listRemovalRequests, { search: 'x'.repeat(101) }), /at most 100/);
  });
});
