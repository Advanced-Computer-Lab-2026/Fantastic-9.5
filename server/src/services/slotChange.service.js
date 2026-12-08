import mongoose from 'mongoose';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Schedule } from '../models/Schedule.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';
import { assignedMeetings, clashesFor } from '../utils/timetable.js';
import { syncSeats } from './seatReservation.service.js';
import { announceFreedSeats } from '../utils/seatEvents.js';
import { notifySlotChange } from './advisorNotification.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

async function context(student, term, session) {
  const schedule = await Schedule.findOne({ student, term }).session(session).lean();
  if (!schedule?.readyForReviewAt || schedule.processedAt) throw new ConflictError('The schedule must be ready for student review.');
  const offerings = await loadOfferings(schedule.entries, session);
  if (!(await resolveScheduleEntries(schedule.entries, offerings)).complete) throw new ConflictError('The schedule is incomplete.');
  return { schedule, offerings };
}

export async function submitChange(actor, input) {
  const term = await findCurrentTerm();
  if (!term) throw new ConflictError('No advising term is available.');
  const created = await mongoose.connection.transaction(async session => {
    const profile = await StudentProfile.findOne({ user: actor.id, studentType: 'advising' }).session(session).lean();
    if (!profile) throw new ForbiddenError('Only advising students may request slot changes.');
    const open = await AcademicTerm.exists({ _id: term._id, advisingDeadline: { $gt: new Date() } }).session(session);
    if (!open) throw new ConflictError('The advising deadline has passed.');
    const { schedule } = await context(actor.id, term._id, session);
    const entry = schedule.entries.find(e => String(e.offering) === input.offering);
    if (String(entry?.[input.slotType + 'Slot']) !== input.currentSlot) throw new ConflictError('This is no longer your assigned slot.');
    await Schedule.updateOne({ _id: schedule._id }, { $inc: { __v: 1 } }, { session });
    const [request] = await SlotChangeRequest.create([{ ...input, student: actor.id, term: term._id, advisor: profile.currentAdvisor }], { session });
    return { id: request.id, status: request.status };
  }).catch(error => {
    if (error.code === 11000) throw new ConflictError('A pending request already exists for this course component.');
    throw error;
  });
  // #119 runs after commit. A lookup failure must not report this saved request as failed.
  try {
    await notifySlotChange({ requestId: created.id, studentId: actor.id, offeringId: input.offering, slotType: input.slotType, event: 'submitted' });
  } catch (error) {
    console.error('Slot-change submission notification failed:', error.message);
  }
  return created;
}

async function authorize(student, actor, session = null) {
  const profile = await StudentProfile.findOne({ user: student, studentType: 'advising' }).session(session).lean();
  if (!profile || (actor.role !== 'coordinator' && !(actor.role === 'advisor' && String(profile.currentAdvisor) === String(actor.id)))) {
    throw new ForbiddenError('You cannot review requests for this student.');
  }
}

export async function pending(student, actor) {
  await authorize(student, actor);
  return SlotChangeRequest.find({ student, status: 'pending' }).populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'code name' } })
    .sort({ createdAt: 1 }).lean();
}

async function pendingRequest(id, actor, session) {
  const request = await SlotChangeRequest.findById(id).session(session).lean();
  if (!request) throw new NotFoundError('Slot-change request not found.');
  await authorize(request.student, actor, session);
  if (request.status !== 'pending') throw new ConflictError('This request has already been resolved.');
  return request;
}

async function inspect(id, actor, session = null) {
  const request = await pendingRequest(id, actor, session);
  const { schedule, offerings } = await context(request.student, request.term, session);
  return { request, schedule, ...compareAssignedSlot(schedule, offerings, request) };
}

function compareAssignedSlot(schedule, offerings, { offering: offeringId, slotType, currentSlot }) {
  const id = String(offeringId);
  const offering = offerings.get(id);
  const entry = schedule.entries.find(item => String(item.offering) === id);
  const field = slotType + 'Slot';
  if (!entry || String(entry[field]) !== String(currentSlot)) throw new ConflictError('The requested slot is no longer assigned.');
  const others = assignedMeetings(schedule.entries, offerings).filter(meeting => meeting.offering !== id || meeting.type !== slotType);
  const slots = offering.slots.filter(slot => slot.type === slotType).map(slot => ({
    id: String(slot._id), group: slot.groupNumber, sessions: slot.sessions,
    remaining: slot.capacity - slot.assignedCount, clashes: clashesFor(slot, others),
  }));
  const current = slots.find(slot => slot.id === String(currentSlot));
  if (!current) throw new ConflictError('The original group is no longer available.');
  return {
    entry, field, comparison: {
      current, alternatives: offering.isPublished ? slots.filter(slot => slot !== current) : [],
      course: { code: offering.course.code, name: offering.course.name, type: slotType },
      unchanged: others.map(({ offering: otherId, slotId, day, startMinute, endMinute, room, type }, index) => {
        const other = offerings.get(otherId);
        return { key: `${slotId}-${index}`, day, startMinute, endMinute, room, type, code: other.course?.code,
          name: other.course?.name, groupNumber: other.slots.find(slot => String(slot._id) === slotId)?.groupNumber };
      }),
    },
  };
}

export async function compare(id, actor) { return (await inspect(id, actor)).comparison; }

// Read access follows submission eligibility and the session student's assigned slot.
export async function previewOwnSlot(actor, input) {
  if (actor.role !== 'student' || !await StudentProfile.exists({ user: actor.id, studentType: 'advising' })) {
    throw new ForbiddenError('Only advising students may preview changes to their assigned slots.');
  }
  const term = await findCurrentTerm();
  if (!term || !await AcademicTerm.exists({ _id: term._id, advisingDeadline: { $gt: new Date() } })) {
    throw new ConflictError('The advising deadline has passed.');
  }
  const { schedule, offerings } = await context(actor.id, term._id, null);
  return compareAssignedSlot(schedule, offerings, input).comparison;
}

export async function decide(id, actor, decision, replacement, note) {
  let released = [];
  const result = await mongoose.connection.transaction(async session => {
    if (decision === 'approved') {
      const { schedule, entry, field, comparison } = await inspect(id, actor, session);
      const alternative = comparison.alternatives.find(s => s.id === replacement);
      if (!alternative) throw new BadRequestError('Choose an alternative of the same component.');
      if (alternative.remaining <= 0 || alternative.clashes.length) throw new ConflictError('The slot is full or clashes with the timetable.');
      const next = schedule.entries.map(e => e === entry ? { ...e, [field]: replacement } : e);
      released = await syncSeats(schedule.entries, next, session);
      const saved = await Schedule.updateOne({ _id: schedule._id, __v: schedule.__v, processedAt: null }, {
        $set: { entries: next, lastUpdatedBy: actor.id }, $inc: { __v: 1 } }, { session, runValidators: true });
      if (!saved.modifiedCount) throw new ConflictError('Schedule changed. Refresh the request.');
    } else {
      await pendingRequest(id, actor, session);
    }
    const updated = await SlotChangeRequest.updateOne({ _id: id, status: 'pending' }, { $set: { status: decision,
      replacementSlot: decision === 'approved' ? replacement : null, responseNote: note, respondedBy: actor.id, respondedAt: new Date() } }, { session });
    if (!updated.modifiedCount) throw new ConflictError('Another reviewer resolved this request.');
    return { status: decision };
  });
  announceFreedSeats(released);
  return result;
}
