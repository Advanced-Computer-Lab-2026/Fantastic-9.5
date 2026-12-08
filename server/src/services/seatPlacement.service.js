// Shared rules for putting an advising student into one lecture, tutorial or lab group outside the
// Advisor's draft editor: waitlist auto-enrollment and graduation-priority seating both use them.
// A group replaces the student's current group of that type when the course is already scheduled
// ("switch"), otherwise the course is added with just that group ("add"). Either way the result must
// not clash with the rest of the timetable and must stay within the student's credit-hour limit.
import { CourseOffering } from '../models/CourseOffering.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { ConflictError } from '../utils/errors.js';
import { assignedMeetings, clashesFor } from '../utils/timetable.js';
import { allowanceFor } from './advisingSchedule.service.js';
import { validateProjectCourses } from './bachelorProject.service.js';

// A rule that stops this placement. `code` is one of WAITLIST_SKIP_REASONS; the message is shown to people.
export class PlacementError extends ConflictError {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const slotLabel = (offering, slot) => `${offering.course?.code ?? 'Course'} ${slot.type} group ${slot.groupNumber}`;

export function isEligibleOffering(offering, profile, term) {
  return Boolean(offering?.isPublished && offering.course && String(offering.term) === String(term._id)
    && (offering.course.offeringSeasons ?? [term.season]).includes(term.season)
    && offering.eligibleGroups.some((group) => group.major === profile.major && group.semester <= profile.currentSemester));
}

export async function loadEntryOfferings(entries, session = null) {
  const offerings = await CourseOffering.find({ _id: { $in: (entries ?? []).map((entry) => entry.offering) } })
    .populate('course', 'code name creditHours').session(session).lean();
  return new Map(offerings.map((offering) => [String(offering._id), offering]));
}

// Labels of the student's other meetings that `slot` would overlap, ignoring the course's own group of that type.
export function clashesInSchedule(entries, offeringById, offering, slot) {
  const others = assignedMeetings(entries, offeringById)
    .filter((meeting) => meeting.offering !== String(offering._id) || meeting.type !== slot.type);
  return clashesFor(slot, others);
}

// Course eligibility for adding a course that is not yet scheduled: not already passed or in progress,
// and every prerequisite passed. Returns a message, or null when eligible.
export async function courseIneligibility(studentId, course, session = null) {
  const records = await CourseRecord.find({ student: studentId }).select('course status').session(session).lean();
  const passed = new Set(records.filter((record) => record.status === 'passed').map((record) => String(record.course)));
  if (passed.has(String(course._id))) return `You have already passed ${course.code}.`;
  if (records.some((record) => String(record.course) === String(course._id) && record.status === 'current')) {
    return `${course.code} is already in progress for you.`;
  }
  const missing = (course.prerequisites ?? []).filter((id) => !passed.has(String(id._id ?? id)));
  if (missing.length) return `${course.code} needs its prerequisites to be passed first.`;
  return null;
}

export async function creditLimit(profile, term, session = null) {
  const { allowedHours } = allowanceFor(profile);
  if (allowedHours === null) return null;
  const active = await ExtraHoursRequest.find({ student: profile.user, term: term._id, decision: 'approved',
    activatedAt: { $ne: null }, revokedAt: null, cancelledAt: null }).select('totalHours').session(session).lean();
  return allowedHours + active.reduce((sum, request) => sum + request.totalHours, 0);
}

// Works out the student's schedule entries with `slot` of `offering` placed, or throws PlacementError.
// `offering` must have its course populated (code, creditHours, prerequisites, offeringSeasons).
// Seats are not touched here: the caller syncs them in the same transaction.
export async function planPlacement({ profile, term, schedule, offering, slot, session = null }) {
  const label = slotLabel(offering, slot);
  if (!isEligibleOffering(offering, profile, term)) {
    throw new PlacementError('ineligible', `${offering.course?.code ?? 'This course'} is no longer offered to you this term.`);
  }
  const entries = schedule?.entries ?? [];
  const current = entries.find((entry) => String(entry.offering) === String(offering._id));
  const field = `${slot.type}Slot`;
  if (current && String(current[field]) === String(slot._id)) {
    throw new PlacementError('ineligible', `You are already in ${label}.`);
  }
  if (current && await SlotChangeRequest.exists({ student: profile.user, term: term._id, offering: offering._id,
    slotType: slot.type, status: 'pending' }).session(session)) {
    throw new PlacementError('pendingSlotChange', `You have a pending slot-change request for ${offering.course.code} ${slot.type}. Withdraw it or wait for its decision.`);
  }
  const offeringById = await loadEntryOfferings(entries, session);
  offeringById.set(String(offering._id), offering);
  let next;
  if (current) {
    next = entries.map((entry) => (entry === current ? { ...entry, [field]: slot._id } : entry));
  } else {
    const reason = await courseIneligibility(profile.user, offering.course, session);
    if (reason) throw new PlacementError('ineligible', reason);
    const limit = await creditLimit(profile, term, session);
    const scheduled = entries.reduce((sum, entry) => sum + (offeringById.get(String(entry.offering))?.course?.creditHours ?? 0), 0);
    if (limit !== null && scheduled + offering.course.creditHours > limit) {
      throw new PlacementError('creditHours', `Adding ${offering.course.code} (${offering.course.creditHours} credit hours) would take you to `
        + `${scheduled + offering.course.creditHours} of your ${limit} allowed credit hours.`);
    }
    next = [...entries, { offering: offering._id, [field]: slot._id }];
  }
  const clashes = clashesInSchedule(next, offeringById, offering, slot);
  if (clashes.length) throw new PlacementError('clash', `${label} overlaps ${clashes.join(', ')} in your timetable.`);
  if (schedule?.bachelorProject) {
    // Like a draft write, this tags each accompanying course with its extra-hours approval.
    try { await validateProjectCourses(next, profile, term._id, session); }
    catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      throw new PlacementError('bachelorProject', error.message);
    }
  }
  return { entries: next, mode: current ? 'switch' : 'add', previousSlot: current?.[field] ? String(current[field]) : null };
}
