// Course requests: an advising student asks their Advisor for one group of a course that is not in
// their schedule yet. When the Advisor approves, the student is enrolled in that group if it still has a
// free seat; if it is full they join its waitlist instead, so a freed seat or a Coordinator's
// graduation-priority seating can reach them later. Approval uses the same placement rules as a waitlist
// enrollment (eligibility, prerequisites, timetable clashes, credit-hour limit).
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseRequest } from '../models/CourseRequest.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { WaitlistEntry } from '../models/WaitlistEntry.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { announceFreedSeats } from '../utils/seatEvents.js';
import { createNotification } from './notification.service.js';
import { syncSeats } from './seatReservation.service.js';
import { PlacementError, clashesInSchedule, courseIneligibility, isEligibleOffering, loadEntryOfferings, planPlacement, slotLabel } from './seatPlacement.service.js';
import { loadOfferingWithCourse } from './waitlistFill.service.js';
import { currentTerm, isOpen, requireAdvisingStudent } from './waitlist.service.js';

const hasSeat = (slot) => slot.assignedCount < slot.capacity;
const sessionsOf = (slot) => slot.sessions.map(({ day, startMinute, endMinute, room }) => ({ day, startMinute, endMinute, room }));

async function notify(input) {
  if (!input.recipient || mongoose.connection.readyState !== 1) return;
  try {
    await createNotification(input);
  } catch (error) {
    console.error('Course request notification failed:', error.message);
  }
}

async function studentName(studentId) {
  const [user, profile] = await Promise.all([
    User.findById(studentId).select('fullName').lean(),
    StudentProfile.findOne({ user: studentId }).select('studentId').lean(),
  ]);
  return `${user?.fullName ?? 'A student'}${profile?.studentId ? ` (${profile.studentId})` : ''}`;
}

// ── Student side ────────────────────────────────────────────────────────────────────────────────

export async function submitCourseRequest(actor, { offering: offeringId, slot: slotId, note }) {
  const profile = await requireAdvisingStudent(actor);
  if (!profile.currentAdvisor) throw new ConflictError('You have no Advisor assigned yet, so there is no one to send the request to.');
  const term = await currentTerm();
  if (!isOpen(term)) throw new ConflictError('The advising deadline has passed, so courses can no longer be requested this term.');
  const offering = await loadOfferingWithCourse(offeringId);
  if (!offering || String(offering.term) !== String(term._id) || !isEligibleOffering(offering, profile, term)) {
    throw new NotFoundError('This course is not offered to you this term. Reload the groups.');
  }
  const slot = offering.slots.find((item) => String(item._id) === slotId);
  if (!slot) throw new NotFoundError('This group no longer exists. Reload the groups.');
  const schedule = await Schedule.findOne({ student: actor.id, term: term._id }).select('entries').lean();
  if (schedule?.entries.some((entry) => String(entry.offering) === String(offering._id))) {
    throw new ConflictError(`${offering.course.code} is already in your schedule. Request a slot change or join a waitlist instead.`);
  }
  const reason = await courseIneligibility(actor.id, offering.course);
  if (reason) throw new BadRequestError(reason);
  let request;
  try {
    request = await CourseRequest.create({ student: actor.id, term: term._id, advisor: profile.currentAdvisor,
      offering: offering._id, slotType: slot.type, slot: slot._id, note: note || null });
  } catch (error) {
    if (error.code === 11000) throw new ConflictError(`You already have a pending request for ${offering.course.code}. Withdraw it to ask for another group.`);
    throw error;
  }
  await notify({ recipient: profile.currentAdvisor, title: 'Course request submitted',
    message: `${await studentName(actor.id)} asked you to add ${slotLabel(offering, slot)}${hasSeat(slot) ? '' : ' (full: approving adds them to its waitlist)'}.`,
    related: { kind: 'courseRequest', item: request._id }, dedupeKey: `courseRequest:${request._id}:submitted` });
  return { id: String(request._id), status: request.status };
}

export async function withdrawCourseRequest(actor, requestId) {
  await requireAdvisingStudent(actor);
  const withdrawn = await CourseRequest.findOneAndUpdate({ _id: requestId, student: actor.id, status: 'pending' },
    { $set: { status: 'withdrawn' } }, { new: true }).lean();
  if (!withdrawn) {
    const own = await CourseRequest.findOne({ _id: requestId, student: actor.id }).select('status').lean();
    if (!own) throw new NotFoundError('This course request is not yours or no longer exists.');
    throw new ConflictError(`This request is already ${own.status}. Reload the page.`);
  }
  const offering = await loadOfferingWithCourse(withdrawn.offering);
  const slot = offering?.slots.find((item) => String(item._id) === String(withdrawn.slot));
  await notify({ recipient: withdrawn.advisor, title: 'Course request withdrawn',
    message: `${await studentName(actor.id)} withdrew their request for ${slot ? slotLabel(offering, slot) : 'a course'}.`,
    related: { kind: 'courseRequest', item: withdrawn._id }, dedupeKey: `courseRequest:${withdrawn._id}:withdrawn` });
  return { id: String(withdrawn._id), status: withdrawn.status };
}

// ── Advisor side ────────────────────────────────────────────────────────────────────────────────

async function authorize(studentId, actor, session = null) {
  const profile = await StudentProfile.findOne({ user: studentId, studentType: 'advising' }).session(session).lean();
  if (!profile || (actor.role !== 'coordinator' && !(actor.role === 'advisor' && String(profile.currentAdvisor) === String(actor.id)))) {
    throw new ForbiddenError('You cannot review course requests for this student.');
  }
  return profile;
}

// Pending requests of one student, with what approving each would do right now.
export async function listPendingForStudent(studentId, actor) {
  await authorize(studentId, actor);
  const requests = await CourseRequest.find({ student: studentId, status: 'pending' }).sort({ createdAt: 1 }).lean();
  if (!requests.length) return [];
  const schedule = await Schedule.findOne({ student: studentId, term: requests[0].term }).select('entries').lean();
  const entries = schedule?.entries ?? [];
  const scheduledOfferings = await loadEntryOfferings(entries);
  return Promise.all(requests.map(async (request) => {
    const offering = await loadOfferingWithCourse(request.offering);
    const slot = offering?.slots.find((item) => String(item._id) === String(request.slot));
    return {
      id: String(request._id), submittedAt: request.createdAt, note: request.note ?? '', slotType: request.slotType,
      course: offering?.course ? { code: offering.course.code, name: offering.course.name, creditHours: offering.course.creditHours } : null,
      group: slot ? { groupNumber: slot.groupNumber, sessions: sessionsOf(slot), capacity: slot.capacity,
        remaining: Math.max(0, slot.capacity - slot.assignedCount),
        clashes: clashesInSchedule(entries, scheduledOfferings, offering, slot) } : null,
      onApprove: !slot ? null : hasSeat(slot) ? 'enrolled' : 'waitlisted',
    };
  }));
}

async function approveInTransaction(request, actor, session) {
  const [term, offering, profile, user] = await Promise.all([
    AcademicTerm.findById(request.term).session(session).lean(),
    loadOfferingWithCourse(request.offering, session),
    StudentProfile.findOne({ user: request.student }).session(session).lean(),
    User.findById(request.student).select('isActive').session(session).lean(),
  ]);
  if (!term || !isOpen(term)) throw new ConflictError('The advising deadline has passed, so this request can only be rejected.');
  const slot = offering?.slots.find((item) => String(item._id) === String(request.slot));
  if (!slot) throw new ConflictError('The requested group no longer exists. Reject the request so the student can ask for another group.');
  if (profile?.enrollmentStatus !== 'active' || !user?.isActive) throw new ConflictError('The student’s enrollment is not active.');
  const schedule = await Schedule.findOne({ student: request.student, term: term._id }).session(session).lean();
  let plan;
  try {
    plan = await planPlacement({ profile, term, schedule, offering, slot, session });
  } catch (error) {
    if (error instanceof PlacementError) throw new ConflictError(`The student cannot take this group. ${error.message}`);
    throw error;
  }
  const label = slotLabel(offering, slot);
  if (hasSeat(slot)) {
    const released = await syncSeats(schedule?.entries ?? [], plan.entries, session);
    if (schedule) {
      const saved = await Schedule.updateOne({ _id: schedule._id, __v: schedule.__v ?? 0 },
        { $set: { entries: plan.entries, lastUpdatedBy: actor.id }, $inc: { __v: 1 } }, { session, runValidators: true });
      if (saved.modifiedCount !== 1) throw new ConflictError('The student’s schedule changed. Reload and try again.');
    } else {
      await Schedule.create([{ student: request.student, term: term._id, template: null, entries: plan.entries, lastUpdatedBy: actor.id }], { session });
    }
    // Any queue place for this component is no longer needed.
    await WaitlistEntry.updateMany({ student: request.student, offering: offering._id, slotType: slot.type, status: 'waiting' },
      { $set: { status: 'cancelled', statusChangedAt: new Date(), closedNote: `Your Advisor enrolled you in ${label} instead.` } }, { session });
    return { outcome: 'enrolled', waitlistEntry: null, released, label };
  }
  let entry = await WaitlistEntry.findOne({ student: request.student, slot: slot._id, status: 'waiting' }).session(session).lean();
  if (!entry) {
    [entry] = await WaitlistEntry.create([{ student: request.student, term: term._id, offering: offering._id,
      slotType: slot.type, slot: slot._id }], { session });
  }
  return { outcome: 'waitlisted', waitlistEntry: entry._id, released: [], label };
}

// `decision` is 'approved' or 'rejected'.
export async function decideCourseRequest(requestId, actor, decision, responseNote) {
  const result = await mongoose.connection.transaction(async (session) => {
    const request = await CourseRequest.findById(requestId).session(session).lean();
    if (!request) throw new NotFoundError('Course request not found.');
    await authorize(request.student, actor, session);
    if (request.status !== 'pending') throw new ConflictError(`This request is already ${request.status}. Reload the student.`);
    const approved = decision === 'approved' ? await approveInTransaction(request, actor, session) : null;
    const updated = await CourseRequest.updateOne({ _id: request._id, status: 'pending' }, { $set: {
      status: decision, outcome: approved?.outcome ?? null, waitlistEntry: approved?.waitlistEntry ?? null,
      responseNote: responseNote || null, respondedBy: actor.id, respondedAt: new Date() } }, { session });
    if (updated.modifiedCount !== 1) throw new ConflictError('Someone else resolved this request. Reload the student.');
    return { request, approved };
  });
  const { request, approved } = result;
  announceFreedSeats(approved?.released ?? []);
  let label = approved?.label;
  if (!label) {
    const offering = await loadOfferingWithCourse(request.offering);
    const slot = offering?.slots.find((item) => String(item._id) === String(request.slot));
    label = slot ? slotLabel(offering, slot) : 'the course';
  }
  const response = responseNote ? ` Advisor’s note: ${responseNote}` : '';
  const message = !approved ? `Your Advisor rejected your request for ${label}.${response}`
    : approved.outcome === 'enrolled' ? `Your Advisor approved your request and added ${label} to your schedule.${response}`
      : `Your Advisor approved your request, but ${label} is full, so you were added to its waitlist. You get a seat automatically when one opens.${response}`;
  await notify({ recipient: request.student,
    title: approved ? (approved.outcome === 'enrolled' ? 'Course request approved' : 'Course request approved: on waitlist') : 'Course request rejected',
    message, related: approved?.waitlistEntry ? { kind: 'waitlistEntry', item: approved.waitlistEntry } : { kind: 'courseRequest', item: request._id },
    dedupeKey: `courseRequest:${request._id}:${decision}` });
  return { status: decision, outcome: approved?.outcome ?? null };
}

