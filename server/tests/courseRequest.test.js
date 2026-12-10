// Course requests: a student asks their Advisor for a group of an unscheduled course; approval enrolls
// them when the group has a seat and puts them on its waitlist when it is full. Database calls are mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { CourseRequest } from '../src/models/CourseRequest.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { Schedule } from '../src/models/Schedule.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { WaitlistEntry } from '../src/models/WaitlistEntry.js';
import { decideCourseRequest, submitCourseRequest, withdrawCourseRequest } from '../src/services/courseRequest.service.js';
import { getWaitlistOptions, joinWaitlist } from '../src/services/waitlist.service.js';
import { ConflictError, ForbiddenError } from '../src/utils/errors.js';

const id = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'));
const term = { _id: id(1), academicYear: '2026/2027', season: 'winter', advisingDeadline: new Date(Date.now() + 86400000) };
const student = { id: id(10), role: 'student' };
const advisor = { id: id(11), role: 'advisor' };

function query(value) {
  const q = { session() { return q; }, select() { return q; }, populate() { return q; }, sort() { return q; },
    lean: async () => (typeof value === 'function' ? value() : value) };
  q.then = (resolve, reject) => q.lean().then(resolve, reject);
  return q;
}

const lecture = (capacity, assignedCount) => ({ _id: id(300), type: 'lecture', groupNumber: 1, capacity, assignedCount,
  sessions: [{ day: 'sunday', startMinute: 705, endMinute: 795, room: 'H2' }] });
const makeOffering = (slot) => ({ _id: id(100), term: term._id, isPublished: true, eligibleGroups: [{ major: 'CS', semester: 5 }],
  course: { _id: id(200), code: 'AS 102', name: 'English', creditHours: 2, prerequisites: [], offeringSeasons: ['winter'] }, slots: [slot] });
const profile = { user: student.id, studentType: 'advising', major: 'CS', currentSemester: 5, academicStanding: 'good',
  enrollmentStatus: 'active', currentAdvisor: advisor.id };

function studentMocks(t, { offering, schedule = null }) {
  t.mock.method(StudentProfile, 'findOne', () => query(profile));
  t.mock.method(User, 'findById', () => query({ isActive: true, fullName: 'Student' }));
  t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(AcademicTerm, 'findById', () => query(term));
  t.mock.method(CourseOffering, 'findById', () => query(() => ({ ...offering, slots: offering.slots.map((item) => ({ ...item })) })));
  t.mock.method(CourseOffering, 'find', () => query([]));
  t.mock.method(Schedule, 'findOne', () => query(schedule));
  t.mock.method(CourseRecord, 'find', () => query([]));
  t.mock.method(ExtraHoursRequest, 'find', () => query([]));
  t.mock.method(SlotChangeRequest, 'exists', () => query(null));
}

test('a student requests a group of an unscheduled course, but not one already scheduled', async (t) => {
  const offering = makeOffering(lecture(150, 4));
  studentMocks(t, { offering });
  const create = t.mock.method(CourseRequest, 'create', async (doc) => ({ ...doc, _id: id(400), status: 'pending' }));
  const result = await submitCourseRequest(student, { offering: String(offering._id), slot: String(id(300)), note: 'Please' });
  assert.equal(result.status, 'pending');
  assert.equal(String(create.mock.calls[0].arguments[0].advisor), String(advisor.id));
  assert.equal(create.mock.calls[0].arguments[0].slotType, 'lecture');

  Schedule.findOne.mock.mockImplementation(() => query({ entries: [{ offering: offering._id, lectureSlot: id(300) }] }));
  await assert.rejects(submitCourseRequest(student, { offering: String(offering._id), slot: String(id(300)) }), /already in your schedule/);
  assert.equal(create.mock.callCount(), 1);
});

test('a full group of an unscheduled course cannot be joined directly; it goes through the Advisor', async (t) => {
  const offering = makeOffering(lecture(1, 1));
  studentMocks(t, { offering });
  t.mock.method(WaitlistEntry, 'create', async () => { throw new Error('must not join'); });
  await assert.rejects(joinWaitlist(student, { offering: String(offering._id), slot: String(id(300)) }),
    (error) => error instanceof ConflictError && /Request it from your Advisor/.test(error.message));
});

function decisionMocks(t, slot) {
  const offering = makeOffering(slot);
  studentMocks(t, { offering, schedule: { _id: id(500), student: student.id, entries: [], __v: 0 } });
  const request = { _id: id(400), student: student.id, term: term._id, advisor: advisor.id, offering: offering._id,
    slotType: 'lecture', slot: slot._id, status: 'pending' };
  t.mock.method(mongoose.connection, 'transaction', (fn) => fn({}));
  t.mock.method(CourseRequest, 'findById', () => query(request));
  const decided = t.mock.method(CourseRequest, 'updateOne', async () => ({ modifiedCount: 1 }));
  return { offering, request, decided };
}

test('approving a group with a free seat enrolls the student and claims the seat', async (t) => {
  const slot = lecture(150, 4);
  const { decided } = decisionMocks(t, slot);
  t.mock.method(CourseOffering, 'findOne', () => query({ slots: [slot] }));
  const claim = t.mock.method(CourseOffering, 'updateOne', async () => ({ modifiedCount: 1 }));
  const saved = t.mock.method(Schedule, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(WaitlistEntry, 'updateMany', async () => ({ modifiedCount: 0 }));
  const waitlist = t.mock.method(WaitlistEntry, 'create', async () => { throw new Error('must not waitlist'); });

  const result = await decideCourseRequest(String(id(400)), advisor, 'approved', null);
  assert.deepEqual(result, { status: 'approved', outcome: 'enrolled' });
  assert.equal(claim.mock.callCount(), 1);
  assert.equal(String(saved.mock.calls[0].arguments[1].$set.entries[0].lectureSlot), String(slot._id));
  assert.equal(decided.mock.calls[0].arguments[1].$set.outcome, 'enrolled');
  assert.equal(waitlist.mock.callCount(), 0);
});

test('approving a full group puts the student on its waitlist without touching seats', async (t) => {
  const slot = lecture(1, 1);
  const { decided } = decisionMocks(t, slot);
  const seats = t.mock.method(CourseOffering, 'updateOne', async () => { throw new Error('must not claim a seat'); });
  t.mock.method(WaitlistEntry, 'findOne', () => query(null));
  const created = t.mock.method(WaitlistEntry, 'create', async ([doc]) => [{ ...doc, _id: id(600) }]);

  const result = await decideCourseRequest(String(id(400)), advisor, 'approved', 'Full for now');
  assert.deepEqual(result, { status: 'approved', outcome: 'waitlisted' });
  assert.equal(seats.mock.callCount(), 0);
  assert.equal(String(created.mock.calls[0].arguments[0][0].slot), String(slot._id));
  assert.equal(String(decided.mock.calls[0].arguments[1].$set.waitlistEntry), String(id(600)));
});

test('only the student’s current Advisor or a Coordinator decides, and a withdrawn request stays withdrawn', async (t) => {
  decisionMocks(t, lecture(150, 4));
  await assert.rejects(decideCourseRequest(String(id(400)), { id: id(99), role: 'advisor' }, 'rejected', null), ForbiddenError);

  t.mock.method(CourseRequest, 'findOneAndUpdate', () => query(null));
  t.mock.method(CourseRequest, 'findOne', () => query({ status: 'approved' }));
  await assert.rejects(withdrawCourseRequest(student, String(id(400))), /already approved/);
});

test('courses the student has passed do not appear in the course list at all', async (t) => {
  const passedOffering = makeOffering(lecture(150, 4));
  const openOffering = { ...makeOffering({ ...lecture(150, 4), _id: id(301) }), _id: id(101),
    course: { ...passedOffering.course, _id: id(201), code: 'CSEN 601' } };
  studentMocks(t, { offering: passedOffering });
  CourseOffering.find.mock.mockImplementation(() => query([passedOffering, openOffering]));
  CourseRecord.find.mock.mockImplementation(() => query([{ course: passedOffering.course._id, status: 'passed' }]));
  t.mock.method(WaitlistEntry, 'find', () => query([]));
  t.mock.method(WaitlistEntry, 'aggregate', async () => []);
  t.mock.method(CourseRequest, 'find', () => query([]));
  const { courses } = await getWaitlistOptions(student);
  assert.deepEqual(courses.map((course) => course.code), ['CSEN 601']);
});
