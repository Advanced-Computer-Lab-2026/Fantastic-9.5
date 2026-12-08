// Fills freed seats from group waitlists. The queue order is automatic: students who need the course to
// graduate (graduationPriority.service.js) come first, everyone else after them, and within each tier
// it is first come, first served. For each group with a free seat, waiting students are tried in that
// order. Each attempt is its own
// transaction: it re-checks the student's eligibility, timetable clashes and credit-hour limit, claims
// the seat with the shared atomic seat update and updates the schedule and the entry together. A
// student who cannot be placed is skipped (and told why, once per reason) but keeps their place; the
// next student is tried. Seats this releases (a student switching groups) are filled in turn.
// Runs after the change that freed the seat has committed (utils/seatEvents.js) and on a sweep.
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { createNotification } from './notification.service.js';
import { syncSeats } from './seatReservation.service.js';
import { PlacementError, planPlacement, slotLabel } from './seatPlacement.service.js';
import { ConflictError } from '../utils/errors.js';
import { graduationPriority } from './graduationPriority.service.js';

const QUEUE_ORDER = { createdAt: 1, _id: 1 };
const OFFERING_COURSE_FIELDS = 'code name creditHours prerequisites offeringSeasons';
const MAX_SCHEDULE_RETRIES = 2;

export function loadOfferingWithCourse(offeringId, session = null) {
  return CourseOffering.findById(offeringId).populate('course', OFFERING_COURSE_FIELDS).session(session).lean();
}

// Waiting entries of one group in seat order, each with its graduation priority ({ flagged, reasons }).
// Flagged students first; the stable sort keeps first come, first served within each tier.
export async function priorityQueue(slotId, courseId, term, session = null) {
  const entries = await WaitlistEntry.find({ slot: slotId, status: 'waiting' }).sort(QUEUE_ORDER).session(session).lean();
  const priority = await graduationPriority(entries.map((entry) => entry.student), courseId, term, session);
  return entries.map((entry) => ({ ...entry, priority: priority.get(String(entry.student)) ?? { flagged: false, reasons: [] } }))
    .sort((a, b) => Number(b.priority.flagged) - Number(a.priority.flagged));
}

// A waiting entry's 1-based place in its group's queue and its priority, or null when it is not waiting.
export async function queuePlace(entry, session = null) {
  const [offering, term] = await Promise.all([
    CourseOffering.findById(entry.offering).select('course').session(session).lean(),
    AcademicTerm.findById(entry.term).select('academicYear season').session(session).lean(),
  ]);
  if (!offering || !term) return null;
  const queue = await priorityQueue(entry.slot, offering.course, term, session);
  const index = queue.findIndex((item) => String(item._id) === String(entry._id));
  return index === -1 ? null : { position: index + 1, priority: queue[index].priority };
}

async function notify(recipient, title, message, entryId, dedupeKey) {
  try {
    await createNotification({ recipient, title, message, related: { kind: 'waitlistEntry', item: entryId }, dedupeKey });
  } catch (error) {
    console.error('Waitlist notification failed:', error.message);
  }
}

async function notifyAdvisor(studentId, title, message, dedupeKey) {
  try {
    const profile = await StudentProfile.findOne({ user: studentId }).select('currentAdvisor').lean();
    const student = await User.findById(studentId).select('fullName').lean();
    if (profile?.currentAdvisor) {
      await createNotification({ recipient: profile.currentAdvisor, title, message: `${student?.fullName ?? 'Your advisee'}: ${message}`, dedupeKey });
    }
  } catch (error) {
    console.error('Waitlist Advisor notification failed:', error.message);
  }
}

// Closes every waiting entry of a group with `status` and tells each student why.
async function closeQueue(slotId, status, note, title) {
  const entries = await WaitlistEntry.find({ slot: slotId, status: 'waiting' }).select('_id student').lean();
  if (!entries.length) return;
  await WaitlistEntry.updateMany({ _id: { $in: entries.map((entry) => entry._id) }, status: 'waiting' },
    { $set: { status, statusChangedAt: new Date(), closedNote: note } });
  await Promise.all(entries.map((entry) => notify(entry.student, title, note, entry._id, `waitlist:${entry._id}:${status}`)));
}

// Loads and checks everything needed to enroll one student, then writes the schedule, seats and entry.
async function enrollInTransaction(entryId, session) {
  const entry = await WaitlistEntry.findOne({ _id: entryId, status: 'waiting' }).session(session).lean();
  if (!entry) return { outcome: 'gone' };
  const [offering, term, profile, user] = await Promise.all([
    loadOfferingWithCourse(entry.offering, session),
    AcademicTerm.findById(entry.term).session(session).lean(),
    StudentProfile.findOne({ user: entry.student }).session(session).lean(),
    User.findById(entry.student).select('isActive').session(session).lean(),
  ]);
  const slot = offering?.slots.find((item) => String(item._id) === String(entry.slot));
  if (!slot || !term) return { outcome: 'gone' };
  if (term.advisingDeadline <= new Date()) return { outcome: 'closed' };
  if (!profile || profile.studentType !== 'advising' || profile.enrollmentStatus !== 'active' || !user?.isActive) {
    throw new PlacementError('ineligible', 'Your account or enrollment is not active.');
  }
  const schedule = await Schedule.findOne({ student: entry.student, term: term._id }).session(session).lean();
  const plan = await planPlacement({ profile, term, schedule, offering, slot, session });
  const released = await syncSeats(schedule?.entries ?? [], plan.entries, session);
  if (schedule) {
    const saved = await Schedule.updateOne({ _id: schedule._id, __v: schedule.__v ?? 0 },
      { $set: { entries: plan.entries, lastUpdatedBy: entry.student }, $inc: { __v: 1 } }, { session, runValidators: true });
    if (saved.modifiedCount !== 1) return { outcome: 'retry' };
  } else {
    await Schedule.create([{ student: entry.student, term: term._id, template: null, entries: plan.entries, lastUpdatedBy: entry.student }], { session });
  }
  const now = new Date();
  const enrolled = await WaitlistEntry.updateOne({ _id: entry._id, status: 'waiting' },
    { $set: { status: 'enrolled', statusChangedAt: now } }, { session });
  if (enrolled.modifiedCount !== 1) return { outcome: 'retry' };
  await WaitlistEntry.updateMany({ student: entry.student, offering: entry.offering, slotType: entry.slotType,
    status: 'waiting', _id: { $ne: entry._id } },
  { $set: { status: 'cancelled', statusChangedAt: now, closedNote: `You were enrolled in ${slotLabel(offering, slot)} instead.` } }, { session });
  return { outcome: 'enrolled', entry, offering, slot, plan, released };
}

async function seatIsFull(offeringId, slotId) {
  const offering = await CourseOffering.findById(offeringId).select('slots').lean();
  const slot = offering?.slots.find((item) => String(item._id) === String(slotId));
  return !slot || slot.assignedCount >= slot.capacity;
}

// One attempt to give the seat to a waiting entry: 'enrolled', 'skipped', 'full', 'gone' or 'closed'.
export async function tryEnroll(entry) {
  for (let attempt = 0; attempt <= MAX_SCHEDULE_RETRIES; attempt += 1) {
    let result;
    try {
      result = await mongoose.connection.transaction((session) => enrollInTransaction(entry._id, session));
    } catch (error) {
      if (error instanceof PlacementError) return { outcome: 'skipped', code: error.code, message: error.message };
      // The shared seat claim reports a full group as a conflict; anything else is unexpected.
      if (error instanceof ConflictError && await seatIsFull(entry.offering, entry.slot)) return { outcome: 'full' };
      throw error;
    }
    if (result.outcome !== 'retry') return result;
  }
  return { outcome: 'gone' };
}

async function recordSkip(entry, offering, slot, code, message) {
  await WaitlistEntry.updateOne({ _id: entry._id, status: 'waiting' },
    { $set: { lastSkippedAt: new Date(), lastSkipReason: code, lastSkipMessage: message } });
  const place = await queuePlace(entry);
  await notify(entry.student, `Waitlist: skipped for ${slotLabel(offering, slot)}`,
    `A seat opened but could not be given to you: ${message} You keep your place${place ? ` (${place.position} in the queue)` : ''}; the seat went to the next student.`,
    entry._id, `waitlist:${entry._id}:skip:${code}`);
}

async function announceEnrollment({ entry, offering, slot, plan }) {
  const label = slotLabel(offering, slot);
  const detail = plan.mode === 'switch'
    ? `It replaces your previous ${slot.type} group in ${offering.course.code}.`
    : `${offering.course.code} was added to your schedule with this ${slot.type} group.`;
  await notify(entry.student, `Waitlist: you got a seat in ${label}`,
    `A seat opened and you were enrolled automatically. ${detail}`, entry._id, `waitlist:${entry._id}:enrolled`);
  await notifyAdvisor(entry.student, `Advisee enrolled from a waitlist`, `enrolled in ${label} from its waitlist.`,
    `waitlist:${entry._id}:enrolled:advisor`);
}

const running = new Map();

// Gives every free seat of one group to the waiting students it can, in queue order (priority first).
// Calls for the same group are merged so two fills never race over the queue in this process
// (concurrent processes stay safe through the atomic seat and status updates).
export function fillGroup(offeringId, slotId) {
  const key = `${offeringId}:${slotId}`;
  const current = running.get(key);
  if (current) { current.again = true; return current.promise; }
  const state = { again: false };
  state.promise = (async () => {
    const freed = [];
    try {
      do {
        state.again = false;
        freed.push(...await fillOnce(offeringId, slotId));
      } while (state.again);
    } finally { running.delete(key); }
    return freed;
  })();
  running.set(key, state);
  return state.promise;
}

async function fillOnce(offeringId, slotId) {
  const released = [];
  const tried = new Set();
  for (;;) {
    const offering = await loadOfferingWithCourse(offeringId);
    const slot = offering?.slots.find((item) => String(item._id) === String(slotId));
    if (!slot) {
      await closeQueue(slotId, 'cancelled', 'This group is no longer offered, so its waitlist was closed.', 'Waitlist closed');
      return released;
    }
    const term = await AcademicTerm.findById(offering.term).select('academicYear season advisingDeadline').lean();
    if (!term || term.advisingDeadline <= new Date()) {
      await closeQueue(slotId, 'expired', `The advising deadline passed, so the waitlist for ${slotLabel(offering, slot)} closed.`, 'Waitlist expired');
      return released;
    }
    if (!offering.isPublished || slot.assignedCount >= slot.capacity) return released;
    const queue = await priorityQueue(slotId, offering.course._id, term);
    const entry = queue.find((item) => !tried.has(String(item._id)));
    if (!entry) return released;
    tried.add(String(entry._id));
    const result = await tryEnroll(entry);
    if (result.outcome === 'enrolled') {
      await announceEnrollment(result);
      released.push(...result.released);
    } else if (result.outcome === 'skipped') {
      await recordSkip(entry, offering, slot, result.code, result.message);
    } else if (result.outcome === 'full') {
      return released;
    } else if (result.outcome === 'closed') {
      continue; // the next pass sees the deadline and closes the queue
    }
  }
}

// Fills the given freed seats and then any seats those enrollments released, until nothing changes.
export async function fillFreedSeats(seats) {
  const queue = [...seats];
  const seen = new Set();
  while (queue.length) {
    const { offering, slot } = queue.shift();
    const key = `${offering}:${slot}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!await WaitlistEntry.exists({ slot, status: 'waiting' })) continue;
    queue.push(...await fillGroup(offering, slot));
  }
}

// Safety net run by the worker: fills every group that has waiting students (seats may have opened
// while the server was down) and closes queues whose term's advising deadline has passed.
export async function sweepWaitlists() {
  const groups = await WaitlistEntry.aggregate([
    { $match: { status: 'waiting' } },
    { $group: { _id: { offering: '$offering', slot: '$slot' } } },
  ]);
  await fillFreedSeats(groups.map(({ _id }) => ({ offering: String(_id.offering), slot: String(_id.slot) })));
}
