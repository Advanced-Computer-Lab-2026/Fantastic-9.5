// Schedule Copilot service and request validation: access, stale or reused runs, option entries and
// derived outcomes. Database calls are isolated mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { AdvisorAssignment } from '../src/models/AdvisorAssignment.js';
import { CopilotRun } from '../src/models/CopilotRun.js';
import { Schedule } from '../src/models/Schedule.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { applyRun, clearNoteReadings, currentConstraints, entriesOf, getRun, readNoteOnce, runOutcome, toRunDto } from '../src/services/copilot.service.js';
import { validateApply, validateGenerate, validateInterpretText } from '../src/middleware/copilotValidation.js';
import { BadRequestError } from '../src/utils/errors.js';

const id = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'));
const studentId = id(1);
const advisor = { id: String(id(2)), role: 'advisor' };
const coordinator = { id: String(id(3)), role: 'coordinator' };
const term = { _id: id(4), academicYear: '2026/2027', season: 'winter' };

function query(value) {
  const q = { session() { return q; }, select() { return q; }, populate() { return q; }, sort() { return q; },
    lean: async () => (typeof value === 'function' ? value() : value) };
  q.then = (resolve, reject) => q.lean().then(resolve, reject);
  return q;
}

function run(extra = {}) {
  return {
    _id: id(10), student: studentId, term: term._id, createdBy: { _id: id(2), fullName: 'Amr Talaat' }, createdByRole: 'advisor',
    createdAt: new Date(), draftVersion: 3, settings: { keepExistingCourses: true }, constraints: [],
    options: [{ optionId: 'A', tags: ['bestMatch'], score: 5, summary: { creditHours: 8, met: [], missed: [], notApplicable: [] },
      courses: [{ course: id(20), offering: id(21), code: 'CSEN 401', name: 'Lab', creditHours: 8, role: 'mandatory',
        extraHoursRequest: null, groups: [{ type: 'lecture', slotId: id(22), groupNumber: 1,
          sessions: [{ day: 'sunday', startMinute: 495, endMinute: 585, room: 'C7.01' }] }] }] }],
    explanation: { source: 'unavailable', perOption: [] }, appliedAt: null, appliedOptionId: null, ...extra,
  };
}

function access(t, { assigned = true } = {}) {
  t.mock.method(StudentProfile, 'findOne', () => query({ user: studentId, studentType: 'advising', major: 'CS', currentSemester: 5 }));
  t.mock.method(AdvisorAssignment, 'exists', () => query(assigned ? { _id: id(30) } : null));
  t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(Schedule, 'findOne', () => query({ _id: id(40), student: studentId, term: term._id, entries: [], __v: 3 }));
}

test('outcomes are derived from the run, never stored', () => {
  assert.equal(runOutcome(run()), 'notApplied');
  assert.equal(runOutcome(run({ appliedAt: new Date(), appliedOptionId: 'A' })), 'applied');
  assert.equal(runOutcome(run({ options: [] })), 'noOptions');
});

test('the run DTO exposes timetable-ready groups and the creator', () => {
  const dto = toRunDto(run());
  assert.equal(dto.createdBy.fullName, 'Amr Talaat');
  assert.equal(dto.options[0].courses[0].groups[0].sessions[0].room, 'C7.01');
  assert.equal(dto.options[0].courses[0].extraHours, false);
  assert.ok(dto.expiresAt > dto.createdAt);
});

test('option entries keep the extra-hours link and every assigned group', () => {
  const entries = entriesOf({ courses: [{ offeringId: 'o1', extraHoursRequest: 'x1',
    groups: [{ type: 'lecture', slotId: 's1' }, { type: 'lab', slotId: 's2' }] }] });
  assert.deepEqual(entries, [{ offering: 'o1', lectureSlot: 's1', labSlot: 's2', extraHoursRequest: 'x1' }]);
});

test('an Advisor cannot open a run of a student who is not assigned to them', async (t) => {
  access(t, { assigned: false });
  t.mock.method(CopilotRun, 'findById', () => query(run()));
  await assert.rejects(getRun(String(id(10)), advisor), (error) => error.statusCode === 403);
});

test('a Coordinator can open any run', async (t) => {
  access(t);
  t.mock.method(CopilotRun, 'findById', () => query(run()));
  assert.equal((await getRun(String(id(10)), coordinator)).id, String(id(10)));
});

test('an option is applied only once', async (t) => {
  access(t);
  t.mock.method(CopilotRun, 'findById', () => query(run({ appliedAt: new Date(), appliedOptionId: 'A' })));
  await assert.rejects(applyRun(String(id(10)), { optionId: 'A', expectedVersion: 3 }, advisor),
    (error) => error.statusCode === 409 && /already applied/.test(error.message));
});

test('options older than the time limit must be generated again', async (t) => {
  access(t);
  t.mock.method(CopilotRun, 'findById', () => query(run({ createdAt: new Date(Date.now() - 31 * 60 * 1000) })));
  await assert.rejects(applyRun(String(id(10)), { optionId: 'A', expectedVersion: 3 }, advisor),
    (error) => error.statusCode === 409 && /Generate new options/.test(error.message));
});

test('an option that is not in the run is refused', async (t) => {
  access(t);
  t.mock.method(CopilotRun, 'findById', () => query(run()));
  await assert.rejects(applyRun(String(id(10)), { optionId: 'C', expectedVersion: 3 }, advisor),
    (error) => error.statusCode === 400);
});

function validated(middleware, body) {
  const req = { body, params: {}, query: {} };
  middleware(req, {}, () => {});
  return req.validated;
}

test('generate requests accept preference and note constraints', () => {
  const result = validated(validateGenerate, {
    expectedVersion: 2, keepExistingCourses: true,
    constraints: [
      { key: 'pref-0', source: 'preference', priority: 0, kind: 'dayOff', day: 'thursday', enabled: true },
      { key: 'note-0', source: 'note', priority: null, kind: 'avoidedTimeRange', day: null, startMinute: 960, endMinute: 1260,
        quote: 'finish by 4pm', enabled: false },
      { key: 'pref-1', source: 'preference', priority: 1, kind: 'preferredGroup', course: { _id: String(id(20)), code: 'CSEN 401' },
        groupNumber: 2, enabled: true },
    ],
  });
  assert.equal(result.constraints.length, 3);
  assert.equal(result.constraints[1].day, undefined);
  assert.equal(result.constraints[2].course, String(id(20)));
});

test('generate requests with bad constraints or extra fields are refused', () => {
  const base = { expectedVersion: 2, keepExistingCourses: true };
  assert.throws(() => validated(validateGenerate, { ...base, constraints: [{ key: 'x', source: 'note', kind: 'dayOff', day: 'monday', enabled: true }] }), BadRequestError);
  assert.throws(() => validated(validateGenerate, { ...base, constraints: [{ key: 'pref-0', source: 'preference', priority: 0, kind: 'dayOff', day: 'friday', enabled: true }] }), BadRequestError);
  assert.throws(() => validated(validateGenerate, { ...base, constraints: [], student: 'x' }), BadRequestError);
  assert.throws(() => validated(validateGenerate, { expectedVersion: -1, keepExistingCourses: true, constraints: [] }), BadRequestError);
});

test('apply requests need a listed option and the draft version', () => {
  assert.deepEqual(validated(validateApply, { optionId: 'B', expectedVersion: 0 }), { optionId: 'B', expectedVersion: 0 });
  assert.throws(() => validated(validateApply, { optionId: 'D', expectedVersion: 0 }), BadRequestError);
  assert.throws(() => validated(validateApply, { optionId: 'A' }), BadRequestError);
});

test('the preference assistant needs a short description', () => {
  assert.equal(validated(validateInterpretText, { text: '  Thursdays off please  ' }).text, 'Thursdays off please');
  assert.throws(() => validated(validateInterpretText, { text: 'hi' }), BadRequestError);
  assert.throws(() => validated(validateInterpretText, { text: 'x'.repeat(1001) }), BadRequestError);
});

test('runs use the preferences the student saved now, keeping only the Advisor\'s switches', () => {
  const course = String(id(20));
  const saved = { note: 'Tuesday mornings are for work', items: [
    { kind: 'dayOff', day: 'thursday' },
    { kind: 'preferredGroup', course: { _id: id(20), code: 'CSEN 301' }, groupNumber: 2 },
  ] };
  const requested = [
    { key: 'pref-0', source: 'preference', priority: 0, kind: 'preferredDay', day: 'saturday', enabled: true },
    { key: 'pref-1', source: 'preference', priority: 1, kind: 'dayOff', day: 'thursday', enabled: true },
    { key: 'pref-2', source: 'preference', priority: 2, kind: 'preferredGroup', course, groupNumber: 2, enabled: false },
    { key: 'note-0', source: 'note', priority: null, kind: 'avoidedTimeRange', day: 'tuesday', startMinute: 480, endMinute: 720, enabled: true },
  ];
  const result = currentConstraints(saved, requested);
  assert.deepEqual(result.map((item) => [item.key, item.kind, item.priority, item.enabled]), [
    ['pref-0', 'dayOff', 0, true],
    ['pref-1', 'preferredGroup', 1, false],
    ['note-0', 'avoidedTimeRange', null, true],
  ]);
  assert.equal(String(result[1].course), course);
  assert.equal(currentConstraints({ ...saved, note: '' }, requested).some((item) => item.source === 'note'), false);
});

test('a note is read once until it changes, and a failed reading is retried', async () => {
  clearNoteReadings();
  let calls = 0;
  const read = async () => { calls += 1; return { items: [], unmatched: [] }; };
  await readNoteOnce('student:term:hash-a', read);
  await readNoteOnce('student:term:hash-a', read);
  assert.equal(calls, 1);
  await readNoteOnce('student:term:hash-b', read);
  assert.equal(calls, 2);
  await assert.rejects(readNoteOnce('student:term:hash-c', async () => { throw new Error('AI down'); }));
  await readNoteOnce('student:term:hash-c', read);
  assert.equal(calls, 3);
  clearNoteReadings();
});

test('the preference assistant is closed after the advising deadline', async (t) => {
  const { interpretMyPreferences } = await import('../src/services/preference.service.js');
  t.mock.method(StudentProfile, 'findOne', () => query({ user: studentId, studentType: 'advising', major: 'CS' }));
  t.mock.method(AcademicTerm, 'findOne', () => query({ ...term, advisingDeadline: new Date(Date.now() - 60000) }));
  await assert.rejects(interpretMyPreferences('Thursdays off please', { id: String(studentId), role: 'student' }),
    (error) => error.statusCode === 409 && /deadline has passed/.test(error.message));
});
