// Seat management: waitlist placement rules, priority-first filling with skips, the
// graduation-priority flag, priority moves and request validation. All database calls are isolated mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { Notification } from '../src/models/Notification.js';
import { Schedule } from '../src/models/Schedule.js';
import { SeatMove } from '../src/models/SeatMove.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { WaitlistEntry } from '../src/models/WaitlistEntry.js';
import { PlacementError, planPlacement } from '../src/services/seatPlacement.service.js';
import { graduationPriority } from '../src/services/graduationPriority.service.js';
import { fillGroup } from '../src/services/waitlistFill.service.js';
import { joinWaitlist, leaveWaitlist } from '../src/services/waitlist.service.js';
import { announceFreedSeats, onSeatsFreed } from '../src/utils/seatEvents.js';
import { validateSeatMove } from '../src/middleware/seatManagementValidation.js';
import { BadRequestError, ConflictError } from '../src/utils/errors.js';

const id = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'));
const term = { _id: id(1), academicYear: '2026/2027', season: 'winter', advisingDeadline: new Date(Date.now() + 86400000),
  termStartDate: new Date(Date.now() - 86400000), termEndDate: new Date(Date.now() + 90 * 86400000) };
const session = (day, start, end) => ({ day, startMinute: start, endMinute: end, room: 'C7.01' });

function query(value) {
  const q = { session() { return q; }, select() { return q; }, populate() { return q; }, sort() { return q; },
    lean: async () => (typeof value === 'function' ? value() : value) };
  q.then = (resolve, reject) => q.lean().then(resolve, reject);
  return q;
}

// A course with one lecture group per number; group 1 Saturday 8:15, group 2 Sunday 8:15.
function makeOffering(n, code, creditHours, slots) {
  return { _id: id(100 + n), term: term._id, isPublished: true,
    eligibleGroups: [{ major: 'CS', semester: 5 }],
    course: { _id: id(200 + n), code, name: code, creditHours, prerequisites: [], offeringSeasons: ['winter'] },
    slots };
}
const slot = (n, groupNumber, sessions, capacity = 1, assignedCount = 1, type = 'lecture') =>
  ({ _id: id(300 + n), type, groupNumber, sessions, capacity, assignedCount });

const profile = (user, extra = {}) => ({ user, studentType: 'advising', major: 'CS', currentSemester: 5,
  academicStanding: 'good', enrollmentStatus: 'active', ...extra });

function noRecordsOrExtras(t) {
  t.mock.method(CourseRecord, 'find', () => query([]));
  t.mock.method(ExtraHoursRequest, 'find', () => query([]));
  t.mock.method(SlotChangeRequest, 'exists', () => query(null));
}

test('placement switches the group of a scheduled course', async (t) => {
  noRecordsOrExtras(t);
  const target = slot(2, 2, [session('sunday', 495, 585)], 30, 10);
  const offering = makeOffering(1, 'CSEN 501', 4, [slot(1, 1, [session('saturday', 495, 585)]), target]);
  const schedule = { entries: [{ offering: offering._id, lectureSlot: offering.slots[0]._id }] };
  t.mock.method(CourseOffering, 'find', () => query([offering]));
  const plan = await planPlacement({ profile: profile(id(9)), term, schedule, offering, slot: target });
  assert.equal(plan.mode, 'switch');
  assert.equal(String(plan.entries[0].lectureSlot), String(target._id));
  assert.equal(plan.entries.length, 1);
});

test('placement adds an unscheduled course and rejects a timetable clash', async (t) => {
  noRecordsOrExtras(t);
  const busy = makeOffering(2, 'CSEN 502', 4, [slot(3, 1, [session('monday', 495, 585)])]);
  const wanted = slot(4, 1, [session('monday', 540, 630)]);
  const offering = makeOffering(3, 'CSEN 503', 4, [wanted]);
  const schedule = { entries: [{ offering: busy._id, lectureSlot: busy.slots[0]._id }] };
  t.mock.method(CourseOffering, 'find', () => query([busy]));
  await assert.rejects(planPlacement({ profile: profile(id(9)), term, schedule, offering, slot: wanted }),
    (error) => error instanceof PlacementError && error.code === 'clash' && /CSEN 502 lecture group 1/.test(error.message));

  const free = slot(5, 2, [session('tuesday', 495, 585)]);
  const plan = await planPlacement({ profile: profile(id(9)), term, schedule, offering: { ...offering, slots: [free] }, slot: free });
  assert.equal(plan.mode, 'add');
  assert.equal(plan.entries.length, 2);
});

test('placement keeps an added course within the credit-hour limit', async (t) => {
  noRecordsOrExtras(t);
  // Semester 5 allows 30 hours; 28 are scheduled, a 4-hour course would make 32.
  const heavy = makeOffering(4, 'CSEN 504', 28, [slot(6, 1, [session('saturday', 495, 585)])]);
  const wanted = slot(7, 1, [session('thursday', 495, 585)]);
  const offering = makeOffering(5, 'CSEN 505', 4, [wanted]);
  t.mock.method(CourseOffering, 'find', () => query([heavy]));
  await assert.rejects(planPlacement({ profile: profile(id(9)), term,
    schedule: { entries: [{ offering: heavy._id, lectureSlot: heavy.slots[0]._id }] }, offering, slot: wanted }),
  (error) => error.code === 'creditHours' && /32 of your 30/.test(error.message));
});

test('placement refuses a group the student already has, and a passed course', async (t) => {
  noRecordsOrExtras(t);
  const own = slot(8, 1, [session('saturday', 495, 585)]);
  const offering = makeOffering(6, 'CSEN 506', 4, [own]);
  t.mock.method(CourseOffering, 'find', () => query([offering]));
  await assert.rejects(planPlacement({ profile: profile(id(9)), term,
    schedule: { entries: [{ offering: offering._id, lectureSlot: own._id }] }, offering, slot: own }), /already in CSEN 506/);
  CourseRecord.find.mock.mockImplementation(() => query([{ course: offering.course._id, status: 'passed' }]));
  await assert.rejects(planPlacement({ profile: profile(id(9)), term, schedule: { entries: [] }, offering, slot: own }),
    /already passed CSEN 506/);
});

test('graduation priority flags the final semester and the latest accepted plan for this term', async (t) => {
  const course = id(500);
  const [finalYear, planned, oldPlanOnly, neither] = [id(11), id(12), id(13), id(14)];
  t.mock.method(StudentProfile, 'find', () => query([
    { user: finalYear, major: 'CS', currentSemester: 10 }, { user: planned, major: 'CS', currentSemester: 6 },
    { user: oldPlanOnly, major: 'CS', currentSemester: 6 }, { user: neither, major: 'CS', currentSemester: 6 }]));
  t.mock.method(Course, 'aggregate', () => ({ session: async () => [{ _id: 'CS', semester: 10 }] }));
  const thisTerm = (courses) => [{ academicYear: term.academicYear, season: term.season, courses }];
  t.mock.method(GraduationPlan, 'find', () => query([
    { student: planned, terms: thisTerm([course]) },
    { student: oldPlanOnly, terms: thisTerm([id(501)]) }, // latest accepted plan moved it elsewhere
    { student: oldPlanOnly, terms: thisTerm([course]) },
  ]));
  const flags = await graduationPriority([finalYear, planned, oldPlanOnly, neither], course, term);
  assert.deepEqual(flags.get(String(finalYear)), { flagged: true, reasons: ['In the final semester of their major'] });
  assert.deepEqual(flags.get(String(planned)), { flagged: true, reasons: ['On their accepted graduation plan for this term'] });
  assert.equal(flags.get(String(oldPlanOnly)).flagged, false);
  assert.equal(flags.get(String(neither)).flagged, false);
});

// In-memory waitlist for two freed lecture seats: the student who needs the course to graduate goes
// first although they joined last, the first student clashes and is skipped, the second gets the seat.
test('freed seats go to graduation-priority students first, then skip clashes in queue order', async (t) => {
  const [first, second, graduating] = [id(21), id(22), id(23)];
  const freed = slot(30, 2, [session('sunday', 495, 585)], 3, 1);
  const offering = makeOffering(10, 'CSEN 601', 4, [freed]);
  const other = makeOffering(11, 'CSEN 602', 4, [slot(31, 1, [session('sunday', 540, 630)], 30, 5)]);
  const entries = [
    { _id: id(41), student: first, term: term._id, offering: offering._id, slotType: 'lecture', slot: freed._id, status: 'waiting', createdAt: new Date(1) },
    { _id: id(42), student: second, term: term._id, offering: offering._id, slotType: 'lecture', slot: freed._id, status: 'waiting', createdAt: new Date(2) },
    { _id: id(43), student: graduating, term: term._id, offering: offering._id, slotType: 'lecture', slot: freed._id, status: 'waiting', createdAt: new Date(3) },
  ];
  const enrolledOrder = [];
  const schedules = new Map([
    [String(first), { _id: id(51), student: first, entries: [{ offering: other._id, lectureSlot: other.slots[0]._id }], __v: 0 }],
    [String(second), { _id: id(52), student: second, entries: [], __v: 0 }],
    [String(graduating), { _id: id(53), student: graduating, entries: [], __v: 0 }],
  ]);
  const notes = [];
  noRecordsOrExtras(t);
  t.mock.method(mongoose.connection, 'transaction', (fn) => fn({}));
  t.mock.method(CourseOffering, 'findById', () => query(() => ({ ...offering, slots: offering.slots.map((item) => ({ ...item })) })));
  t.mock.method(CourseOffering, 'find', ({ _id: { $in: ids } }) => query([offering, other].filter((item) => ids.some((x) => String(x) === String(item._id)))));
  t.mock.method(CourseOffering, 'findOne', () => query({ slots: [freed] }));
  t.mock.method(CourseOffering, 'updateOne', async (filter) => {
    if (freed.assignedCount >= freed.capacity) return { modifiedCount: 0 };
    assert.equal(String(filter.slots.$elemMatch._id), String(freed._id));
    freed.assignedCount += 1; return { modifiedCount: 1 };
  });
  t.mock.method(AcademicTerm, 'findById', () => query(term));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(profile(filter.user)));
  t.mock.method(User, 'findById', () => query({ isActive: true, fullName: 'Student' }));
  t.mock.method(Schedule, 'findOne', (filter) => query(schedules.get(String(filter.student)) ?? null));
  t.mock.method(Schedule, 'updateOne', async (filter, update) => {
    const schedule = [...schedules.values()].find((item) => String(item._id) === String(filter._id));
    schedule.entries = update.$set.entries; return { modifiedCount: 1 };
  });
  t.mock.method(StudentProfile, 'find', () => query([first, second, graduating]
    .map((user) => ({ user, major: 'CS', currentSemester: user === graduating ? 10 : 5 }))));
  t.mock.method(Course, 'aggregate', () => ({ session: async () => [{ _id: 'CS', semester: 10 }] }));
  t.mock.method(GraduationPlan, 'find', () => query([]));
  t.mock.method(WaitlistEntry, 'find', () => query(() => entries.filter((entry) => entry.status === 'waiting')));
  t.mock.method(WaitlistEntry, 'findOne', (filter) => query(() => entries.find((entry) => entry.status === 'waiting'
    && String(entry._id) === String(filter._id)) ?? null));
  t.mock.method(WaitlistEntry, 'updateOne', async (filter, update) => {
    const entry = entries.find((item) => String(item._id) === String(filter._id) && item.status === 'waiting');
    if (!entry) return { modifiedCount: 0 };
    if (update.$set.status === 'enrolled') enrolledOrder.push(entry.student);
    Object.assign(entry, update.$set); return { modifiedCount: 1 };
  });
  t.mock.method(WaitlistEntry, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(Notification, 'findOneAndUpdate', async (filter, update) => { notes.push(update.$setOnInsert); return update.$setOnInsert; });

  await fillGroup(String(offering._id), String(freed._id));

  assert.deepEqual(enrolledOrder, [graduating, second], 'priority first, then first come, first served');
  assert.equal(entries[0].status, 'waiting', 'the skipped student keeps their place');
  assert.equal(entries[0].lastSkipReason, 'clash');
  assert.equal(freed.assignedCount, 3);
  assert.equal(String(schedules.get(String(second)).entries[0].lectureSlot), String(freed._id));
  assert.equal(schedules.get(String(first)).entries.length, 1, 'the skipped student’s schedule is unchanged');
  assert.ok(notes.some((note) => String(note.recipient) === String(first) && /skipped/.test(note.title)));
  assert.ok(notes.some((note) => String(note.recipient) === String(second) && /got a seat/.test(note.title)));
});

test('joining is refused while the group has free seats or after the advising deadline', async (t) => {
  const actor = { id: id(61), role: 'student' };
  const open = slot(70, 1, [session('saturday', 495, 585)], 30, 10);
  const offering = makeOffering(20, 'CSEN 701', 4, [open]);
  t.mock.method(StudentProfile, 'findOne', () => query(profile(actor.id)));
  t.mock.method(User, 'findById', () => query({ isActive: true }));
  const findTerm = t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(CourseOffering, 'findById', () => query(offering));
  t.mock.method(Schedule, 'findOne', () => query(null));
  noRecordsOrExtras(t);
  const create = t.mock.method(WaitlistEntry, 'create', async () => { throw new Error('must not join'); });
  await assert.rejects(joinWaitlist(actor, { offering: String(offering._id), slot: String(open._id) }),
    (error) => error instanceof ConflictError && /20 free seat/.test(error.message));
  findTerm.mock.mockImplementation(() => query({ ...term, advisingDeadline: new Date(Date.now() - 1000) }));
  await assert.rejects(joinWaitlist(actor, { offering: String(offering._id), slot: String(open._id) }), /advising deadline has passed/);
  assert.equal(create.mock.callCount(), 0);
});

test('normal students cannot use waitlists', async (t) => {
  t.mock.method(StudentProfile, 'findOne', () => query(profile(id(62), { studentType: 'normal' })));
  t.mock.method(User, 'findById', () => query({ isActive: true }));
  await assert.rejects(joinWaitlist({ id: id(62), role: 'student' }, { offering: String(id(1)), slot: String(id(2)) }), /Only advising students/);
});

test('leaving only changes the student’s own waiting place', async (t) => {
  const actor = { id: id(63), role: 'student' };
  t.mock.method(StudentProfile, 'findOne', () => query(profile(actor.id)));
  t.mock.method(User, 'findById', () => query({ isActive: true }));
  const update = t.mock.method(WaitlistEntry, 'findOneAndUpdate', () => query(null));
  t.mock.method(WaitlistEntry, 'findOne', () => query(null));
  await assert.rejects(leaveWaitlist(actor, String(id(64))), /not yours/);
  assert.deepEqual(update.mock.calls[0].arguments[0], { _id: String(id(64)), student: actor.id, status: 'waiting' });
});

test('a seat move needs a reason and a target group only when moving', () => {
  const base = { offering: String(id(1)), fromSlot: String(id(2)), student: String(id(3)), beneficiaryEntry: String(id(4)) };
  const run = (body) => { const req = { body }; validateSeatMove(req, {}, () => {}); return req.validated; };
  assert.throws(() => run({ ...base, action: 'moved', toSlot: String(id(5)), reason: 'short' }), BadRequestError);
  assert.throws(() => run({ ...base, action: 'removed', toSlot: String(id(5)), reason: 'No free group fits the timetable.' }), /no target group/);
  assert.throws(() => run({ ...base, action: 'moved', reason: 'Needed for final-semester student.' }), /group to move the student to/);
  assert.equal(run({ ...base, action: 'removed', reason: '  No other group has a free seat.  ' }).reason, 'No other group has a free seat.');
});

test('freed seats are announced once per seat and never throw into the writer', async (t) => {
  t.mock.method(console, 'error', () => {});
  const received = [];
  const stop = onSeatsFreed((seats) => { received.push(seats); throw new Error('listener failed'); });
  t.after(stop);
  announceFreedSeats([{ offering: id(1), slot: id(2) }, { offering: id(1), slot: id(2) }, { offering: null, slot: id(3) }]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received, [[{ offering: String(id(1)), slot: String(id(2)) }]]);
});

test('a priority move gives the seat to the first flagged student and never moves normal or flagged students', async (t) => {
  const { moveForPriority } = await import('../src/services/seatPriority.service.js');
  const coordinator = { id: id(80), role: 'coordinator' };
  const [mover, receiver, earlier] = [id(81), id(82), id(84)];
  const from = slot(90, 1, [session('saturday', 495, 585)], 1, 1);
  const to = slot(92, 2, [session('sunday', 495, 585)], 2, 0);
  const offering = makeOffering(30, 'CSEN 801', 4, [from, to]);
  const waiting = [ // `earlier` joined first but does not need the course to graduate
    { _id: id(93), student: earlier, term: term._id, offering: offering._id, slotType: 'lecture', slot: from._id, status: 'waiting', createdAt: new Date(1) },
    { _id: id(91), student: receiver, term: term._id, offering: offering._id, slotType: 'lecture', slot: from._id, status: 'waiting', createdAt: new Date(2) },
  ];
  const profiles = new Map([mover, receiver, earlier].map((user) => [String(user), profile(user, { currentSemester: user === receiver ? 10 : 6 })]));
  const schedules = new Map([[String(mover), { _id: id(95), student: mover, entries: [{ offering: offering._id, lectureSlot: from._id }], __v: 0 }]]);
  const created = [];
  const notes = [];
  noRecordsOrExtras(t);
  t.mock.method(mongoose.connection, 'transaction', (fn) => fn({}));
  t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(CourseOffering, 'findById', () => query(() => ({ ...offering, slots: offering.slots.map((item) => ({ ...item })) })));
  t.mock.method(CourseOffering, 'find', () => query([offering]));
  t.mock.method(CourseOffering, 'findOne', () => query({ slots: offering.slots }));
  t.mock.method(CourseOffering, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(WaitlistEntry, 'find', () => query(() => waiting.filter((entry) => entry.status === 'waiting')));
  t.mock.method(WaitlistEntry, 'updateOne', async (filter, update) => {
    const entry = waiting.find((item) => String(item._id) === String(filter._id) && item.status === 'waiting');
    if (!entry) return { modifiedCount: 0 };
    Object.assign(entry, update.$set); return { modifiedCount: 1 };
  });
  t.mock.method(WaitlistEntry, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(StudentProfile, 'find', () => query(() => [...profiles.values()]));
  t.mock.method(StudentProfile, 'findOne', (filter) => query(() => profiles.get(String(filter.user)) ?? null));
  t.mock.method(User, 'findById', () => query({ isActive: true }));
  t.mock.method(Course, 'aggregate', () => ({ session: async () => [{ _id: 'CS', semester: 10 }] }));
  t.mock.method(GraduationPlan, 'find', () => query([]));
  t.mock.method(Schedule, 'findOne', (filter) => query(() => schedules.get(String(filter.student)) ?? null));
  t.mock.method(Schedule, 'updateOne', async (filter, update) => {
    const schedule = [...schedules.values()].find((item) => String(item._id) === String(filter._id));
    schedule.entries = update.$set.entries; return { modifiedCount: 1 };
  });
  t.mock.method(Schedule, 'create', async ([doc]) => { created.push(doc); return [doc]; });
  t.mock.method(SeatMove, 'create', async ([doc]) => [{ _id: id(99), ...doc }]);
  t.mock.method(Notification, 'findOneAndUpdate', async (filter, update) => { notes.push(update.$setOnInsert); return update.$setOnInsert; });
  const input = { offering: String(offering._id), fromSlot: String(from._id), student: String(mover), action: 'moved',
    toSlot: String(to._id), beneficiaryEntry: String(id(91)), reason: 'Final-semester student needs this seat.' };

  await assert.rejects(moveForPriority({ ...input, beneficiaryEntry: String(id(93)) }, coordinator), /waitlist changed/);
  profiles.set(String(mover), profile(mover, { studentType: 'normal' }));
  await assert.rejects(moveForPriority(input, coordinator), /Normal student/);
  profiles.set(String(mover), profile(mover, { currentSemester: 10 }));
  await assert.rejects(moveForPriority(input, coordinator), /Needs this course to graduate/);
  await assert.rejects(moveForPriority(input, { id: id(83), role: 'advisor' }), /Only Coordinators/);
  assert.equal(created.length, 0, 'nothing is written while a check fails');

  profiles.set(String(mover), profile(mover, { currentSemester: 6 }));
  const result = await moveForPriority(input, coordinator);
  assert.equal(result.move.beneficiaryEntry, String(id(91)));
  assert.equal(String(schedules.get(String(mover)).entries[0].lectureSlot), String(to._id));
  assert.equal(String(created[0].entries[0].lectureSlot), String(from._id), 'the flagged student takes the freed seat');
  assert.equal(waiting[1].status, 'enrolled');
  assert.equal(waiting[0].status, 'waiting', 'the earlier, non-priority student keeps waiting');
  assert.ok(notes.some((note) => String(note.recipient) === String(mover) && /group changed/.test(note.title)));
  assert.ok(notes.some((note) => String(note.recipient) === String(receiver) && /got a seat/.test(note.title)));
});

test('the seat overview lists each offering once with its curriculum places and group counts', async (t) => {
  const { listSeatOfferings } = await import('../src/services/seatPriority.service.js');
  const shared = makeOffering(40, 'DMET 502', 4, [slot(94, 1, [session('sunday', 495, 585)], 30, 30)]);
  shared.course.curriculum = [{ major: 'DMET', semester: 5 }, { major: 'CS', semester: 7 }];
  const unplaced = makeOffering(41, 'ELCT 101', 4, [slot(95, 1, [], 20, 4)]);
  t.mock.method(AcademicTerm, 'findOne', () => query(term));
  t.mock.method(CourseOffering, 'find', () => query([unplaced, shared]));
  t.mock.method(WaitlistEntry, 'aggregate', async () => []);
  const result = await listSeatOfferings({ id: id(80), role: 'coordinator' });
  assert.deepEqual(result.offerings.map((item) => [item.code, item.curriculum]), [
    ['DMET 502', [{ major: 'DMET', semester: 5 }, { major: 'CS', semester: 7 }]],
    ['ELCT 101', []],
  ]);
  assert.deepEqual(result.offerings[0].groups.map((group) => [group.assigned, group.capacity, group.waiting]), [[30, 30, 0]]);
});
