import test from 'node:test';
import assert from 'node:assert/strict';
import { collectValidationIssues } from '../src/services/advisingValidation.service.js';
import { planExtraHoursActivation } from '../src/services/extraHoursActivation.service.js';
import { getStudentSchedule } from '../src/services/scheduleView.service.js';
import { Course } from '../src/models/Course.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { Schedule } from '../src/models/Schedule.js';
import { User } from '../src/models/User.js';

const query = value => {
  const q = { select: () => q, populate: () => q, session: () => q, sort: () => q,
    lean: async () => structuredClone(value), then: (ok, fail) => Promise.resolve(value).then(ok, fail) };
  return q;
};
const profile = { user: 'student', studentType: 'advising', currentSemester: 7, major: 'CS', gpa: 2 };
const term = { _id: 'term', season: 'winter', academicYear: '2026/2027', advisingDeadline: new Date('2099-01-01') };
const catalogue = ['AS102', 'SM101', 'CPS402', 'RPW401', 'CSEN101'].map(code => ({
  _id: code, code, name: code, curriculum: [{ major: 'CS', semester: 1 }],
}));
const allPassed = catalogue.map(course => ({ course: course._id, status: 'passed' }));

function validationFixture(t) {
  const state = { records: allPassed, offerings: [], extras: [] };
  t.mock.method(Course, 'find', () => query(catalogue));
  t.mock.method(CourseRecord, 'find', filter => query(filter.status
    ? state.records.filter(record => record.status === filter.status) : state.records));
  t.mock.method(CourseOffering, 'find', () => query(state.offerings));
  t.mock.method(ExtraHoursRequest, 'find', () => query(state.extras));
  t.mock.method(MandatoryCourseRemovalRequest, 'find', () => query([]));
  return state;
}

test('an eligible project-only schedule can pass validation, while an ordinary empty draft cannot', async t => {
  validationFixture(t);
  const issues = await collectValidationIssues(profile, term, { entries: [], bachelorProject: { season: 'winter' } });
  assert.deepEqual(issues, []);
  const emptyIssues = await collectValidationIssues(profile, term, { entries: [] });
  assert.ok(emptyIssues.some(issue => issue.type === 'emptyDraft' && issue.severity === 'blocking'));
});

test('review/processing rechecks bachelor eligibility and settled companion approvals without mutating entries', async t => {
  const state = validationFixture(t);
  const schedule = { entries: [], bachelorProject: { season: 'spring' } };
  state.records = allPassed.filter(record => record.course !== 'RPW401');
  let issues = await collectValidationIssues(profile, term, schedule);
  assert.ok(issues.some(issue => issue.type === 'bachelorProject' && /RPW401/.test(issue.message)));
  state.records = allPassed;
  state.offerings = [{ _id: 'offering', term: 'term', isPublished: true, slots: [{
    _id: 'slot', type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 1,
    sessions: [{ day: 'saturday', startMinute: 600, endMinute: 660, room: 'B1' }],
  }], course: { _id: 'newCourse', code: 'CSEN901', name: 'Advanced computing', type: 'core',
    creditHours: 3, lectureHours: 2, prerequisites: [] } }];
  schedule.entries = [{ offering: 'offering', lectureSlot: 'slot' }];
  issues = await collectValidationIssues(profile, term, schedule);
  assert.ok(issues.some(issue => issue.type === 'bachelorProject' && /settled/.test(issue.message)));
  state.extras = [{ _id: 'approval', totalHours: 3, items: [{ course: 'newCourse' }] }];
  issues = await collectValidationIssues(profile, term, schedule);
  assert.deepEqual(issues, []);
  assert.equal(schedule.entries[0].extraHoursRequest, undefined, 'a validation read must not rewrite the draft');
});

test('students can review their project-only Ready schedule, while ordinary empty drafts remain private', async t => {
  const schedule = { _id: 'schedule', entries: [], readyForReviewAt: new Date(), bachelorProject: { season: 'winter' } };
  t.mock.method(User, 'findOne', () => query({ fullName: 'Test Student', email: 'test@student.guc.edu.eg' }));
  t.mock.method(StudentProfile, 'findOne', () => query(profile));
  t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(Schedule, 'findOne', () => query(schedule));
  let result = await getStudentSchedule('student', { id: 'student', role: 'student' });
  assert.equal(result.available, true);
  assert.equal(result.schedule.complete, true);
  assert.equal(result.schedule.bachelorProjectSeason, 'winter');
  delete schedule.bachelorProject;
  result = await getStudentSchedule('student', { id: 'student', role: 'student' });
  assert.equal(result.available, false);
  assert.equal(result.schedule, null);
});

test('settlement refuses a third core, a third humanities, or an elective beside a project before writing', async t => {
  const offering = (id, type = 'core', name = id, code = id) => ({ _id: `offering-${id}`,
    course: { _id: id, code, name, type, creditHours: 2, prerequisites: [], offeringSeasons: ['winter'] } });
  const state = { selected: [offering('core1'), offering('core2')], addition: offering('core3') };
  t.mock.method(StudentProfile, 'findOne', () => query(profile));
  t.mock.method(AcademicTerm, 'findById', () => query(term));
  t.mock.method(Schedule, 'findOne', () => query({ entries: state.selected.map(({ _id }) => ({ offering: _id })),
    bachelorProject: { season: 'winter' } }));
  t.mock.method(CourseOffering, 'find', filter => query(filter.term ? [state.addition] : state.selected));
  t.mock.method(CourseRecord, 'find', () => query([]));
  t.mock.method(ExtraHoursRequest, 'find', () => query([]));
  t.mock.method(Schedule, 'updateOne', () => assert.fail('preflight may not write schedules'));
  t.mock.method(ExtraHoursRequest, 'updateOne', () => assert.fail('preflight may not activate requests'));
  const run = () => planExtraHoursActivation({ _id: 'request', student: 'student', term: 'term', totalHours: 2,
    items: [{ course: state.addition.course._id }] }, {});
  await assert.rejects(run, /at most two core/);
  state.selected = [offering('de1', 'huma', 'German 1', 'DE101'), offering('seminar', 'huma', 'Seminar')];
  state.addition = offering('de2', 'huma', 'German 2', 'DE201');
  await assert.rejects(run, /at most two core/);
  state.selected = [];
  state.addition = offering('elective', 'elective');
  await assert.rejects(run, /Only core courses/);
  state.selected = [offering('core1'), offering('core2'), offering('de1', 'huma', 'German 1', 'DE101')];
  state.addition = offering('seminar', 'huma', 'Seminar');
  const plan = await run();
  assert.equal(plan.entries[0].extraHoursRequest, 'request');
  assert.equal(plan.entries[0].offering, 'offering-seminar');
});
