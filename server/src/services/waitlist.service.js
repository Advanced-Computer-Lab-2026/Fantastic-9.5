// Student side of group waitlists: browse this term's groups, join the queue for a full group,
// see your place and leave at any time. Places follow the automatic queue order: students who need the
// course to graduate first, then first come, first served. Only advising students use waitlists, and only until the
// term's advising deadline. Seats are given by waitlistFill.service.js, never here.
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { SLOT_TYPES, WAITLIST_STATUS_LABELS } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { clashesInSchedule, courseIneligibility, creditLimit, isEligibleOffering, loadEntryOfferings, slotLabel } from './seatPlacement.service.js';
import { loadOfferingWithCourse, queuePlace } from './waitlistFill.service.js';
import { CourseRequest } from '../models/CourseRequest.js';
import { CourseRecord } from '../models/CourseRecord.js';

export async function requireAdvisingStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only advising students can use group waitlists.');
  const [profile, user] = await Promise.all([
    StudentProfile.findOne({ user: actor.id }).lean(),
    User.findById(actor.id).select('isActive').lean(),
  ]);
  if (!profile || profile.studentType !== 'advising') throw new ForbiddenError('Only advising students can use group waitlists.');
  if (profile.enrollmentStatus !== 'active' || !user?.isActive) {
    throw new ForbiddenError('Your enrollment is not active, so you cannot join a waitlist. Contact your Advisor.');
  }
  return profile;
}

export async function currentTerm() {
  const term = await findCurrentTerm();
  if (!term) throw new ConflictError('No academic term is set up yet, so there are no groups to wait for.');
  return term;
}

export const isOpen = (term) => term.advisingDeadline > new Date();
const termSummary = (term) => ({ id: String(term._id), academicYear: term.academicYear, season: term.season,
  advisingDeadline: term.advisingDeadline, open: isOpen(term) });
const sessionsOf = (slot) => slot.sessions.map(({ day, startMinute, endMinute, room }) => ({ day, startMinute, endMinute, room }));

// Every published group offered to the student this term, with its seats and the student's queue place.
export async function getWaitlistOptions(actor) {
  const profile = await requireAdvisingStudent(actor);
  const term = await currentTerm();
  const [offerings, entries, counts, schedule, requests, passedRecords] = await Promise.all([
    CourseOffering.find({ term: term._id, isPublished: true, 'eligibleGroups.major': profile.major })
      .populate('course', 'code name creditHours offeringSeasons').lean(),
    WaitlistEntry.find({ student: actor.id, term: term._id, status: 'waiting' }).lean(),
    WaitlistEntry.aggregate([{ $match: { term: term._id, status: 'waiting' } }, { $group: { _id: '$slot', waiting: { $sum: 1 } } }]),
    Schedule.findOne({ student: actor.id, term: term._id }).select('entries').lean(),
    CourseRequest.find({ student: actor.id, term: term._id, status: 'pending' }).lean(),
    CourseRecord.find({ student: actor.id, status: 'passed' }).select('course').lean(),
  ]);
  // Courses the student has already passed are not offered here at all.
  const passed = new Set(passedRecords.map((record) => String(record.course)));
  const requestOf = new Map(requests.map((request) => [String(request.offering), { id: String(request._id),
    slotId: String(request.slot), slotType: request.slotType, submittedAt: request.createdAt }]));
  // The student's timetable, so each group can say what it would overlap (the same check a seat placement makes).
  const scheduled = schedule?.entries ?? [];
  const [scheduledOfferings, limit] = await Promise.all([loadEntryOfferings(scheduled), creditLimit(profile, term)]);
  const entryOf = new Map(scheduled.map((entry) => [String(entry.offering), entry]));
  const scheduledHours = scheduled.reduce((sum, entry) => sum + (scheduledOfferings.get(String(entry.offering))?.course?.creditHours ?? 0), 0);
  const waitingBySlot = new Map(counts.map((row) => [String(row._id), row.waiting]));
  const waiting = new Map(entries.map((entry) => [String(entry.slot), entry]));
  const places = new Map(await Promise.all(entries.map(async (entry) => [String(entry.slot), await queuePlace(entry)])));
  const courses = offerings.filter((offering) => isEligibleOffering(offering, profile, term) && !passed.has(String(offering.course._id)))
    .sort((a, b) => a.course.code.localeCompare(b.course.code))
    .map((offering) => ({
      offeringId: String(offering._id), courseId: String(offering.course._id), code: offering.course.code,
      name: offering.course.name, creditHours: offering.course.creditHours, scheduled: entryOf.has(String(offering._id)),
      request: requestOf.get(String(offering._id)) ?? null,
      groups: [...offering.slots].sort((a, b) => SLOT_TYPES.indexOf(a.type) - SLOT_TYPES.indexOf(b.type) || a.groupNumber - b.groupNumber)
        .map((slot) => {
          const entry = waiting.get(String(slot._id));
          return { slotId: String(slot._id), type: slot.type, groupNumber: slot.groupNumber, sessions: sessionsOf(slot),
            capacity: slot.capacity, remainingCapacity: Math.max(0, slot.capacity - slot.assignedCount),
            full: slot.assignedCount >= slot.capacity, waiting: waitingBySlot.get(String(slot._id)) ?? 0,
            waitlist: entry ? { entryId: String(entry._id), position: places.get(String(slot._id))?.position ?? null } : null,
            current: String(entryOf.get(String(offering._id))?.[`${slot.type}Slot`] ?? '') === String(slot._id),
            clashes: clashesInSchedule(scheduled, scheduledOfferings, offering, slot) };
        }),
    }));
  return { term: termSummary(term), courses, credits: limit === null ? null : { scheduled: scheduledHours, limit } };
}

export async function joinWaitlist(actor, { offering: offeringId, slot: slotId }) {
  const profile = await requireAdvisingStudent(actor);
  const term = await currentTerm();
  if (!isOpen(term)) throw new ConflictError('The advising deadline has passed, so waitlists for this term are closed.');
  const offering = await loadOfferingWithCourse(offeringId);
  if (!offering || String(offering.term) !== String(term._id) || !isEligibleOffering(offering, profile, term)) {
    throw new NotFoundError('This course is not offered to you this term. Reload the groups.');
  }
  const slot = offering.slots.find((item) => String(item._id) === slotId);
  if (!slot) throw new NotFoundError('This group no longer exists. Reload the groups.');
  const label = slotLabel(offering, slot);
  const schedule = await Schedule.findOne({ student: actor.id, term: term._id }).select('entries').lean();
  const current = schedule?.entries.find((entry) => String(entry.offering) === String(offering._id));
  if (current && String(current[`${slot.type}Slot`]) === slotId) throw new ConflictError(`You are already in ${label}.`);
  if (!current) {
    const reason = await courseIneligibility(actor.id, offering.course);
    if (reason) throw new BadRequestError(reason);
  }
  if (slot.assignedCount < slot.capacity) {
    throw new ConflictError(`${label} still has ${slot.capacity - slot.assignedCount} free seat(s), so it has no waitlist. Ask your Advisor to assign it.`);
  }
  // A course that is not in the schedule yet goes through the Advisor first (courseRequest.service.js),
  // whose approval places the student on this waitlist.
  if (!current) {
    throw new ConflictError(`${offering.course.code} is not in your schedule yet. Request it from your Advisor; if they approve, you join this waitlist.`);
  }
  let entry;
  try {
    entry = await WaitlistEntry.create({ student: actor.id, term: term._id, offering: offering._id, slotType: slot.type, slot: slot._id });
  } catch (error) {
    if (error.code === 11000) throw new ConflictError(`You are already on the waitlist for ${label}.`);
    throw error;
  }
  return { entry: await toEntry(entry.toObject(), new Map([[String(offering._id), offering]]), new Map([[String(term._id), term]])) };
}

export async function leaveWaitlist(actor, entryId) {
  await requireAdvisingStudent(actor);
  const left = await WaitlistEntry.findOneAndUpdate({ _id: entryId, student: actor.id, status: 'waiting' },
    { $set: { status: 'left', statusChangedAt: new Date() } }, { new: true }).lean();
  if (left) return { id: String(left._id), status: left.status };
  const own = await WaitlistEntry.findOne({ _id: entryId, student: actor.id }).select('status').lean();
  if (!own) throw new NotFoundError('This waitlist place is not yours or no longer exists.');
  throw new ConflictError(`You are no longer waiting for this group (${WAITLIST_STATUS_LABELS[own.status].toLowerCase()}). Reload your waitlists.`);
}

async function toEntry(entry, offeringById, termById) {
  const place = entry.status === 'waiting' ? await queuePlace(entry) : null;
  const offering = offeringById.get(String(entry.offering));
  const slot = offering?.slots.find((item) => String(item._id) === String(entry.slot));
  const term = termById.get(String(entry.term));
  return {
    id: String(entry._id), status: entry.status, statusLabel: WAITLIST_STATUS_LABELS[entry.status],
    joinedAt: entry.createdAt, statusChangedAt: entry.statusChangedAt ?? null,
    course: offering?.course ? { code: offering.course.code, name: offering.course.name } : null,
    slotType: entry.slotType,
    group: slot ? { groupNumber: slot.groupNumber, sessions: sessionsOf(slot), capacity: slot.capacity,
      remainingCapacity: Math.max(0, slot.capacity - slot.assignedCount) } : null,
    term: term ? { academicYear: term.academicYear, season: term.season } : null,
    position: place?.position ?? null,
    priority: place?.priority ?? null,
    lastSkip: entry.lastSkippedAt ? { at: entry.lastSkippedAt, message: entry.lastSkipMessage } : null,
    closedNote: entry.closedNote ?? null,
    priorityMove: Boolean(entry.priorityMove),
  };
}

// The student's own waitlist places, newest first, across terms.
export async function listMyWaitlists(actor) {
  await requireAdvisingStudent(actor);
  const term = await findCurrentTerm();
  const entries = await WaitlistEntry.find({ student: actor.id }).sort({ createdAt: -1, _id: -1 })
    .populate('term', 'academicYear season').lean();
  const offerings = await CourseOffering.find({ _id: { $in: entries.map((entry) => entry.offering) } })
    .populate('course', 'code name').lean();
  const offeringById = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const termById = new Map(entries.filter((entry) => entry.term).map((entry) => [String(entry.term._id), entry.term]));
  const items = await Promise.all(entries.map((entry) => toEntry({ ...entry, term: entry.term?._id ?? entry.term }, offeringById, termById)));
  return { term: term ? termSummary(term) : null, items };
}
