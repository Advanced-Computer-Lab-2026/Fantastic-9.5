import mongoose from 'mongoose';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Schedule } from '../models/Schedule.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';
import { assignedMeetings, clashesFor } from '../utils/timetable.js';
import { syncSeats } from './seatReservation.service.js';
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
  // #119 tell the student's Advisor once the request has committed.
  await notifySlotChange({ requestId: created.id, studentId: actor.id, offeringId: input.offering, slotType: input.slotType, event: 'submitted' });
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
  const offering = offerings.get(String(request.offering));
  const entry = schedule.entries.find(e => String(e.offering) === String(request.offering));
  const field = request.slotType + 'Slot';
  if (!entry || String(entry[field]) !== String(request.currentSlot)) throw new ConflictError('The requested slot is no longer assigned.');
  const others = assignedMeetings(schedule.entries, offerings).filter(m => !(m.offering === String(request.offering) && m.type === request.slotType));
  const slots = offering.slots.filter(s => s.type === request.slotType).map(s => ({ id: String(s._id), group: s.groupNumber,
    sessions: s.sessions, remaining: s.capacity - s.assignedCount, clashes: clashesFor(s, others) }));
  const current = slots.find(s => s.id === String(request.currentSlot));
  if (!current) throw new ConflictError('The original group is no longer available. Reject the stale request.');
  return { request, schedule, entry, field, comparison: { current, alternatives: offering.isPublished ? slots.filter(s => s !== current) : [] } };
}

export async function compare(id, actor) { return (await inspect(id, actor)).comparison; }

export function decide(id, actor, decision, replacement, note) {
  return mongoose.connection.transaction(async session => {
    if (decision === 'approved') {
      const { schedule, entry, field, comparison } = await inspect(id, actor, session);
      const alternative = comparison.alternatives.find(s => s.id === replacement);
      if (!alternative) throw new BadRequestError('Choose an alternative of the same component.');
      if (alternative.remaining <= 0 || alternative.clashes.length) throw new ConflictError('The slot is full or clashes with the timetable.');
      const next = schedule.entries.map(e => e === entry ? { ...e, [field]: replacement } : e);
      await syncSeats(schedule.entries, next, session);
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
}
