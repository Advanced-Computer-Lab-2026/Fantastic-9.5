// Graduation-priority seating (Coordinator only). Students who need a course to graduate are placed at
// the front of its waitlists automatically (waitlistFill.service.js), so a free seat always reaches them
// first. When their group is full, a Coordinator frees a seat: an advising student who does not need the
// course moves to another group of the same course with a free seat and no clash, or, when no group
// fits, leaves the course. The seat goes to the first graduation-priority student in the queue who can
// be placed; the Coordinator never picks them. Normal students and graduation-priority students are
// never moved. A reason is required; the move is logged in SeatMove and both students are notified.
import mongoose from 'mongoose';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { SeatMove } from '../models/SeatMove.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { announceFreedSeats } from '../utils/seatEvents.js';
import { mandatoryIds } from './advisingSchedule.service.js';
import { validateProjectCourses } from './bachelorProject.service.js';
import { createNotification } from './notification.service.js';
import { graduationPriority } from './graduationPriority.service.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { syncSeats } from './seatReservation.service.js';
import { PlacementError, clashesInSchedule, loadEntryOfferings, planPlacement, slotLabel } from './seatPlacement.service.js';
import { loadOfferingWithCourse, priorityQueue } from './waitlistFill.service.js';

function requireCoordinator(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can manage graduation-priority seating.');
}

async function currentTerm() {
  const term = await findCurrentTerm();
  if (!term) throw new ConflictError('No academic term is set up yet.');
  return term;
}

// The offering and group, which must belong to the current term.
async function loadGroup(offeringId, slotId, term, session = null) {
  const offering = await loadOfferingWithCourse(offeringId, session);
  if (!offering || String(offering.term) !== String(term._id)) throw new NotFoundError('This course is not offered in the current term. Reload the course list.');
  const slot = offering.slots.find((item) => String(item._id) === String(slotId));
  if (!slot) throw new NotFoundError('This group no longer exists. Reload the course.');
  return { offering, slot };
}

const groupSummary = (slot, waiting = 0, priorityWaiting = 0) => ({ slotId: String(slot._id), type: slot.type,
  groupNumber: slot.groupNumber, sessions: slot.sessions, capacity: slot.capacity, assigned: slot.assignedCount,
  remainingCapacity: Math.max(0, slot.capacity - slot.assignedCount), waiting, priorityWaiting });

const bySlotOrder = (a, b) => SLOT_TYPES.indexOf(a.type) - SLOT_TYPES.indexOf(b.type) || a.groupNumber - b.groupNumber;

// This term's offerings with every group's seats, waitlist size and how many waiting students need
// the course to graduate.
export async function listSeatOfferings(actor) {
  requireCoordinator(actor);
  const term = await currentTerm();
  const [offerings, queues] = await Promise.all([
    CourseOffering.find({ term: term._id })
      .populate('course', 'code name creditHours curriculum').lean(),
    WaitlistEntry.aggregate([
      { $match: { term: term._id, status: 'waiting' } },
      { $group: { _id: { offering: '$offering', slot: '$slot' }, students: { $push: '$student' } } },
    ]),
  ]);
  const studentsBySlot = new Map(queues.map((row) => [String(row._id.slot), row.students]));
  const result = [];
  for (const offering of offerings.filter((item) => item.course).sort((a, b) => a.course.code.localeCompare(b.course.code))) {
    const waitingIds = offering.slots.flatMap((slot) => studentsBySlot.get(String(slot._id)) ?? []);
    const priority = waitingIds.length ? await graduationPriority(waitingIds, offering.course._id, term) : new Map();
    result.push({ offeringId: String(offering._id), code: offering.course.code, name: offering.course.name, isPublished: offering.isPublished,
      // Where the course sits in each major's curriculum: [{ major, semester }], empty when unknown.
      curriculum: (offering.course.curriculum ?? []).map(({ major, semester }) => ({ major, semester })),
      groups: [...offering.slots].sort(bySlotOrder).map((slot) => {
        const students = studentsBySlot.get(String(slot._id)) ?? [];
        return groupSummary(slot, students.length, students.filter((id) => priority.get(String(id))?.flagged).length);
      }) });
  }
  return { term: { id: String(term._id), academicYear: term.academicYear, season: term.season, advisingDeadline: term.advisingDeadline },
    offerings: result };
}

async function studentRows(ids) {
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('fullName email').lean(),
    StudentProfile.find({ user: { $in: ids } }).select('user studentId studentType major currentSemester').lean(),
  ]);
  const userById = new Map(users.map((user) => [String(user._id), user]));
  const profileById = new Map(profiles.map((profile) => [String(profile.user), profile]));
  return (id) => {
    const user = userById.get(String(id));
    const profile = profileById.get(String(id));
    return { userId: String(id), fullName: user?.fullName ?? 'Unknown student', email: user?.email ?? null,
      studentId: profile?.studentId ?? null, studentType: profile?.studentType ?? null, major: profile?.major ?? null,
      semester: profile?.currentSemester ?? null };
  };
}

const notMovable = (reason) => ({ kind: 'none', reason });

// What freeing this student's seat would do: { kind: 'move', targets } (other groups with a free seat
// and no clash), { kind: 'remove' } (no group fits, so they would leave the course) or
// { kind: 'none', reason }. `unavailable` lists the other groups that cannot take them, and why.
async function seatOption(studentId, profile, priority, schedule, { term, offering, slot }, session = null) {
  if (profile?.studentType !== 'advising') return notMovable('Normal student: their schedule is never changed by priority seating.');
  if (priority?.flagged) return notMovable('Needs this course to graduate.');
  const field = `${slot.type}Slot`;
  const entry = schedule?.entries.find((item) => String(item.offering) === String(offering._id) && String(item[field]) === String(slot._id));
  if (!entry) return notMovable(`No longer in ${slotLabel(offering, slot)}. Reload the group.`);
  if (await SlotChangeRequest.exists({ student: studentId, term: term._id, offering: offering._id, status: 'pending' }).session(session)) {
    return notMovable(`Has a pending slot-change request for ${offering.course.code}. It must be decided first.`);
  }
  const offeringById = await loadEntryOfferings(schedule.entries, session);
  offeringById.set(String(offering._id), offering);
  const targets = [];
  const unavailable = [];
  for (const target of offering.slots.filter((item) => item.type === slot.type && String(item._id) !== String(slot._id)).sort(bySlotOrder)) {
    if (target.assignedCount >= target.capacity) { unavailable.push({ groupNumber: target.groupNumber, reason: 'Full' }); continue; }
    const next = schedule.entries.map((item) => (item === entry ? { ...item, [field]: target._id } : item));
    const clashes = clashesInSchedule(next, offeringById, offering, target);
    if (clashes.length) unavailable.push({ groupNumber: target.groupNumber, reason: `Overlaps ${clashes.join(', ')}` });
    else targets.push(target);
  }
  const base = { schedule, entry, unavailable };
  if (targets.length) return { ...base, kind: 'move', targets };
  if (entry.extraHoursRequest) {
    return notMovable('No other group fits them, and the course came from an extra-hours request, so it cannot be removed.');
  }
  if ((await mandatoryIds(studentId, term._id, session)).has(String(offering.course._id))) {
    return notMovable(`No other group fits them, and ${offering.course.code} is mandatory for them (failed or unattended), so it cannot be removed.`);
  }
  return { ...base, kind: 'remove' };
}

const publicOption = ({ kind, reason, targets, unavailable }) => ({ kind, reason: reason ?? null,
  targets: targets?.map((target) => groupSummary(target)) ?? [], unavailable: unavailable ?? [] });

// The first graduation-priority student in the queue who can take the seat under the usual placement
// rules, plus the flagged students ahead of them who cannot (and why).
async function nextBeneficiary(queue, { term, offering, slot }, session = null) {
  const skipped = [];
  for (const waiting of queue.filter((item) => item.priority.flagged)) {
    const [profile, user, schedule] = await Promise.all([
      StudentProfile.findOne({ user: waiting.student }).session(session).lean(),
      User.findById(waiting.student).select('isActive').session(session).lean(),
      Schedule.findOne({ student: waiting.student, term: term._id }).session(session).lean(),
    ]);
    try {
      if (!profile || profile.enrollmentStatus !== 'active' || !user?.isActive) throw new PlacementError('ineligible', 'Their enrollment is not active.');
      const plan = await planPlacement({ profile, term, schedule, offering, slot, session });
      return { waiting, schedule, plan, skipped };
    } catch (error) {
      if (!(error instanceof PlacementError)) throw error;
      skipped.push({ waiting, message: error.message });
    }
  }
  return { waiting: null, skipped };
}

// What the group page shows next: 'free' (a seat is open; the queue fills it automatically),
// 'noPriority' (nobody waiting needs the course to graduate), 'blocked' (none of them can be placed)
// or 'ready' (free a seat for `beneficiary`).
function seatStatus(slot, queue, next) {
  if (slot.assignedCount < slot.capacity) return 'free';
  if (!queue.some((item) => item.priority.flagged)) return 'noPriority';
  return next.waiting ? 'ready' : 'blocked';
}

// One group: who receives the next freed seat, every enrolled student with what freeing their seat
// would do, the waitlist in its automatic order and this course's move history.
export async function getGroupRoster(offeringId, slotId, actor) {
  requireCoordinator(actor);
  const term = await currentTerm();
  const { offering, slot } = await loadGroup(offeringId, slotId, term);
  const ctx = { term, offering, slot };
  const field = `${slot.type}Slot`;
  const [schedules, queue, moves] = await Promise.all([
    Schedule.find({ term: term._id, entries: { $elemMatch: { offering: offering._id, [field]: slot._id } } }).lean(),
    priorityQueue(slot._id, offering.course._id, term),
    SeatMove.find({ offering: offering._id }).sort({ createdAt: -1 }).populate('student beneficiary performedBy', 'fullName').lean(),
  ]);
  const enrolledIds = schedules.map((item) => item.student);
  const [row, priority, profiles] = await Promise.all([
    studentRows([...enrolledIds, ...queue.map((item) => item.student)]),
    graduationPriority(enrolledIds, offering.course._id, term),
    StudentProfile.find({ user: { $in: enrolledIds } }).lean(),
  ]);
  const profileOf = new Map(profiles.map((profile) => [String(profile.user), profile]));
  const next = slot.assignedCount >= slot.capacity ? await nextBeneficiary(queue, ctx) : { waiting: null, skipped: [] };
  const students = await Promise.all(schedules.map(async (schedule) => {
    const id = String(schedule.student);
    const studentPriority = priority.get(id) ?? { flagged: false, reasons: [] };
    const profile = profileOf.get(id);
    return { ...row(schedule.student), priority: studentPriority,
      scheduleStatus: getWorkflow(profile ?? { studentType: 'advising' }, schedule).workflowStatus,
      option: publicOption(await seatOption(id, profile, studentPriority, schedule, ctx)) };
  }));
  const positionOf = new Map(queue.map((entry, index) => [String(entry._id), index + 1]));
  const groupOf = (id) => offering.slots.find((item) => String(item._id) === String(id))?.groupNumber ?? null;
  return {
    term: { id: String(term._id), academicYear: term.academicYear, season: term.season },
    course: { offeringId: String(offering._id), code: offering.course.code, name: offering.course.name, isPublished: offering.isPublished },
    group: groupSummary(slot, queue.length, queue.filter((item) => item.priority.flagged).length),
    status: seatStatus(slot, queue, next),
    beneficiary: next.waiting ? { entryId: String(next.waiting._id), position: positionOf.get(String(next.waiting._id)),
      ...row(next.waiting.student), priority: next.waiting.priority } : null,
    skippedPriority: next.skipped.map(({ waiting, message }) => ({ entryId: String(waiting._id), ...row(waiting.student), message })),
    students: students.sort((a, b) => a.fullName.localeCompare(b.fullName)),
    waitlist: queue.map((entry, index) => ({ entryId: String(entry._id), position: index + 1, joinedAt: entry.createdAt,
      ...row(entry.student), priority: entry.priority,
      lastSkip: entry.lastSkippedAt ? { at: entry.lastSkippedAt, message: entry.lastSkipMessage } : null })),
    moves: moves.map((move) => ({ id: String(move._id), action: move.action, slotType: move.slotType,
      student: move.student?.fullName ?? 'Unknown student', beneficiary: move.beneficiary?.fullName ?? 'Unknown student',
      fromGroupNumber: move.fromGroupNumber ?? groupOf(move.fromSlot), toGroupNumber: move.toGroupNumber,
      reason: move.reason, performedBy: move.performedBy?.fullName ?? 'Unknown Coordinator', at: move.createdAt })),
  };
}

async function saveSchedule(schedule, entries, actorId, session) {
  const saved = await Schedule.updateOne({ _id: schedule._id, __v: schedule.__v ?? 0 },
    { $set: { entries, lastUpdatedBy: actorId }, $inc: { __v: 1 } }, { session, runValidators: true });
  if (saved.modifiedCount !== 1) throw new ConflictError('A schedule changed while you were working. Reload the group and try again.');
}

async function moveInTransaction(input, actor, session) {
  const term = await currentTerm();
  const { offering, slot } = await loadGroup(input.offering, input.fromSlot, term, session);
  const ctx = { term, offering, slot };
  const label = slotLabel(offering, slot);
  if (slot.assignedCount < slot.capacity) {
    throw new ConflictError(`${label} has a free seat, so its waitlist fills it automatically. Nothing was changed.`);
  }

  // 1. The seat goes to the first graduation-priority student who can take it: the one the Coordinator saw.
  const queue = await priorityQueue(slot._id, offering.course._id, term, session);
  const next = await nextBeneficiary(queue, ctx, session);
  if (!next.waiting) throw new ConflictError(`No student who needs ${offering.course.code} to graduate can take this seat right now. Nothing was changed.`);
  if (String(next.waiting._id) !== String(input.beneficiaryEntry)) {
    throw new ConflictError('The waitlist changed since you opened this group, so someone else would receive the seat. Reload the group and check again.');
  }

  // 2. The student giving up the seat moves to another group or leaves the course.
  const [profile, schedule, movedPriority] = await Promise.all([
    StudentProfile.findOne({ user: input.student }).session(session).lean(),
    Schedule.findOne({ student: input.student, term: term._id }).session(session).lean(),
    graduationPriority([input.student], offering.course._id, term, session),
  ]);
  const option = await seatOption(input.student, profile, movedPriority.get(String(input.student)), schedule, ctx, session);
  if (option.kind === 'none') throw new ConflictError(option.reason);
  const field = `${slot.type}Slot`;
  let movedEntries;
  let target = null;
  if (input.action === 'moved') {
    if (option.kind !== 'move') throw new ConflictError('No other group fits this student any more, so they can only be removed from the course. Reload the group.');
    target = option.targets.find((item) => String(item._id) === String(input.toSlot));
    if (!target) throw new ConflictError('That group is now full or clashes with this student\'s timetable. Reload the group and choose another.');
    movedEntries = schedule.entries.map((item) => (item === option.entry ? { ...item, [field]: target._id } : item));
  } else {
    if (option.kind !== 'remove') throw new ConflictError('Another group now has a free seat that fits this student. Move them instead of removing them.');
    movedEntries = schedule.entries.filter((item) => item !== option.entry);
    if (schedule.bachelorProject) await validateProjectCourses(movedEntries, profile, term._id, session);
  }
  const movedReleased = await syncSeats(schedule.entries, movedEntries, session);
  await saveSchedule(schedule, movedEntries, actor.id, session);

  // 3. The graduation-priority student takes the freed seat.
  const { waiting, plan } = next;
  const beneficiaryReleased = await syncSeats(next.schedule?.entries ?? [], plan.entries, session);
  if (next.schedule) await saveSchedule(next.schedule, plan.entries, actor.id, session);
  else await Schedule.create([{ student: waiting.student, term: term._id, template: null, entries: plan.entries, lastUpdatedBy: actor.id }], { session });

  // 4. Log the move and close the beneficiary's other queue places for this component.
  const [move] = await SeatMove.create([{ term: term._id, offering: offering._id, slotType: slot.type, action: input.action,
    student: input.student, fromSlot: slot._id, fromGroupNumber: slot.groupNumber,
    toSlot: target?._id ?? null, toGroupNumber: target?.groupNumber ?? null,
    beneficiary: waiting.student, waitlistEntry: waiting._id, reason: input.reason, performedBy: actor.id }], { session });
  const now = new Date();
  const enrolled = await WaitlistEntry.updateOne({ _id: waiting._id, status: 'waiting' },
    { $set: { status: 'enrolled', statusChangedAt: now, priorityMove: move._id } }, { session });
  if (enrolled.modifiedCount !== 1) throw new ConflictError('The waitlist changed while you were working. Reload the group.');
  await WaitlistEntry.updateMany({ student: waiting.student, offering: offering._id, slotType: slot.type, status: 'waiting', _id: { $ne: waiting._id } },
    { $set: { status: 'cancelled', statusChangedAt: now, closedNote: `You were enrolled in ${label} instead.` } }, { session });

  // The freed seat went straight to the beneficiary; anything else released can go to the queues.
  const freed = [...movedReleased.filter((seat) => seat.slot !== String(slot._id)), ...beneficiaryReleased];
  return { move, offering, slot, target, beneficiary: waiting.student, entryId: waiting._id, plan, freed };
}

async function notifyMove({ move, offering, slot, target, beneficiary, entryId, plan }, reason) {
  const course = offering.course.code;
  const moved = move.action === 'moved'
    ? { title: `Your ${course} ${slot.type} group changed`,
      message: `A Coordinator moved you from ${slot.type} group ${slot.groupNumber} to group ${target.groupNumber} of ${course} to free a seat for a student who needs it to graduate. Your new group fits your timetable. Reason: ${reason}` }
    : { title: `You were removed from ${course}`,
      message: `A Coordinator removed you from ${course} because no other ${slot.type} group had a free seat that fits your timetable, and a student who needs it to graduate took the seat. Reason: ${reason} Contact your Advisor about your schedule.` };
  const detail = plan.mode === 'switch' ? `It replaces your previous ${slot.type} group.` : `${course} was added to your schedule.`;
  const notes = [
    { recipient: move.student, ...moved, related: null, dedupeKey: `seatMove:${move._id}:student` },
    { recipient: beneficiary, title: `You got a seat in ${slotLabel(offering, slot)}`,
      message: `You were first in line because you need ${course} to graduate, and a Coordinator freed a seat for you in ${slotLabel(offering, slot)}. ${detail}`,
      related: { kind: 'waitlistEntry', item: entryId }, dedupeKey: `seatMove:${move._id}:beneficiary` },
  ];
  const profiles = await StudentProfile.find({ user: { $in: [move.student, beneficiary] } }).select('user currentAdvisor').lean();
  for (const profile of profiles) {
    if (!profile.currentAdvisor) continue;
    const received = String(profile.user) === String(beneficiary);
    const outcome = move.action === 'moved' ? ` (moved to group ${target.groupNumber})` : ' (removed from the course)';
    notes.push({ recipient: profile.currentAdvisor, title: 'Graduation-priority seat change',
      message: `${received ? 'Your advisee received' : 'Your advisee gave up'} a seat in ${slotLabel(offering, slot)}${received ? '' : outcome}. Reason: ${reason}`,
      related: null, dedupeKey: `seatMove:${move._id}:advisor:${profile.user}` });
  }
  await Promise.all(notes.map((note) => createNotification(note).catch((error) => {
    console.error('Seat move notification failed:', error.message);
  })));
}

// Frees a seat in a full group by moving (or removing) an advising student who does not need the
// course, and gives it to the first graduation-priority student in the queue, all in one transaction.
export async function moveForPriority(input, actor) {
  requireCoordinator(actor);
  const result = await mongoose.connection.transaction((session) => moveInTransaction(input, actor, session));
  await notifyMove(result, input.reason);
  announceFreedSeats(result.freed);
  return { move: { id: String(result.move._id), action: result.move.action, beneficiaryEntry: String(result.entryId) } };
}
