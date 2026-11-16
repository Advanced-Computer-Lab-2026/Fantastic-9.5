// #37 whole-schedule swap completion: the signed-in normal student completes an
// eligible open request and moves into the requester's current group. Both
// students exchange group assignments and every slot; subjects never change.
import mongoose from 'mongoose';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { loadSwapContext } from './scheduleSwap.service.js';
import { swapOpen } from './swapRequest.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

function seats(entries) {
  const result = new Map();
  for (const entry of entries ?? []) for (const type of SLOT_TYPES) {
    const slot = entry[`${type}Slot`];
    if (slot) result.set(`${entry.offering}:${slot}`, { offering: String(entry.offering), slot: String(slot) });
  }
  return result;
}

// Seat writes use the same atomic conditional pattern as group assignment (#30).
async function releaseSeat(offering, slot, session) {
  const result = await CourseOffering.updateOne({ _id: offering,
    slots: { $elemMatch: { _id: slot, assignedCount: { $gte: 1 } } } },
  { $inc: { 'slots.$.assignedCount': -1 } }, { session });
  if (result.modifiedCount !== 1) {
    throw new ConflictError('An existing seat reservation could not be released. Ask an Administrator to check the offering.');
  }
}

async function claimSeat(offering, slot, expectedCapacity, session) {
  const result = await CourseOffering.updateOne({ _id: offering, isPublished: true,
    slots: { $elemMatch: { _id: slot, capacity: expectedCapacity, assignedCount: { $lt: expectedCapacity } } } },
  { $inc: { 'slots.$.assignedCount': 1 } }, { session });
  if (result.modifiedCount !== 1) {
    throw new ConflictError('A required group is now full or unavailable. The whole-schedule swap was cancelled.');
  }
}

export async function completeSwapRequest(input, actor) {
  const { profile, term, schedule } = await loadSwapContext(actor);
  const now = new Date();
  if (!term) throw new NotFoundError('No academic term has been set up yet. Check back once the term is announced.');
  if (!schedule?.processedAt) {
    throw new BadRequestError('You need an assigned schedule before you can complete another student’s swap. A Coordinator assigns your study group.');
  }
  if (!swapOpen(term, now)) {
    throw new ConflictError('The whole-schedule swap deadline for this term has passed, so requests can no longer be completed.');
  }

  return mongoose.connection.transaction(async (session) => {
    // Every rule is revalidated on the freshest in-transaction state before the
    // first write, so a failing validation cannot modify anything (rules 3, 7).
    const request = await SwapRequest.findOne({ _id: input.requestId, term: term._id }).session(session).lean();
    if (!request || request.status !== 'open') {
      throw new ConflictError('This swap request is no longer open or was removed. Reload the open requests.');
    }
    if (String(request.student) === String(actor.id)) {
      throw new ConflictError('You cannot complete your own swap request.');
    }
    const requesterProfile = await StudentProfile.findOne({ user: request.student }).session(session).lean();
    const requesterSchedule = await Schedule.findOne({ student: request.student, term: term._id }).session(session).lean();
    if (!requesterProfile || requesterProfile.studentType !== 'normal') {
      throw new ConflictError('The requester no longer has a valid normal-student group. The request cannot be completed.');
    }
    if (!requesterSchedule?.processedAt) {
      throw new ConflictError('The requester’s schedule is not processed, so this swap cannot be completed.');
    }
    if (!request.desiredGroupNumbers.includes(profile.studyGroup)) {
      throw new ConflictError('This request no longer targets your study group. Reload the open requests.');
    }
    const byId = await loadOfferings([...schedule.entries, ...requesterSchedule.entries], session);
    const ownCourses = await resolveScheduleEntries(schedule.entries, byId);
    const otherCourses = await resolveScheduleEntries(requesterSchedule.entries, byId);
    if (!ownCourses.complete || !otherCourses.complete) {
      throw new ConflictError('Both schedules must cover every required course before the swap can be completed.');
    }
    if (ownCourses.courses.length !== otherCourses.courses.length
      || !ownCourses.courses.every((course) => otherCourses.courses.some((other) => other.code === course.code))) {
      throw new ConflictError('Both students must have exactly the same subjects for this swap.');
    }

    // Exchange plan: each student releases the seats they are leaving, then the
    // seats they are taking are claimed. Releasing BOTH students first keeps the
    // exchanged slots available for the incoming student even when they were full.
    const couples = [
      { slotKeys: seats(schedule.entries), replaceKeys: seats(requesterSchedule.entries) },
      { slotKeys: seats(requesterSchedule.entries), replaceKeys: seats(schedule.entries) },
    ];
    for (const { slotKeys, replaceKeys } of couples) for (const [key, { offering, slot }] of slotKeys) {
      if (!replaceKeys.has(key)) await releaseSeat(offering, slot, session);
    }
    const moves = [
      { from: schedule, entries: requesterSchedule.entries, templateId: requesterSchedule.template ?? null },
      { from: requesterSchedule, entries: schedule.entries, templateId: schedule.template ?? null },
    ];
    for (const { slotKeys, replaceKeys } of couples) {
      for (const [key, { offering, slot }] of replaceKeys) if (!slotKeys.has(key)) {
        const expected = byId.get(offering)?.slots?.find((item) => String(item._id) === slot)?.capacity;
        await claimSeat(offering, slot, expected, session);
      }
    }
    for (const move of moves) {
      // The version filter re-checks the snapshot read inside this transaction,
      // so a concurrent schedule edit cannot be overwritten.
      const moved = await Schedule.findOneAndUpdate({ _id: move.from._id, __v: move.from.__v ?? 0 },
        { $set: { entries: move.entries, template: move.templateId, lastUpdatedBy: actor.id },
          $inc: { __v: 1 } }, { session, new: true, runValidators: true });
      if (!moved) throw new ConflictError('A schedule changed during the swap. Reload the requests and try again.');
    }

    // Both study groups swap only after every seat and schedule write succeeded.
    // The requester moves into the completing student's old group, so it is
    // captured before the exchange rewrites either profile (#38 group details).
    const requesterNewGroupNumber = profile.studyGroup;
    const swapped = await StudentProfile.updateOne({ _id: profile._id },
      { $set: { studyGroup: requesterProfile.studyGroup }, $inc: { __v: 1 } }, { session });
    const requesterSwapped = await StudentProfile.updateOne({ _id: requesterProfile._id },
      { $set: { studyGroup: profile.studyGroup }, $inc: { __v: 1 } }, { session });
    if (swapped.modifiedCount !== 1 || requesterSwapped.modifiedCount !== 1) {
      throw new ConflictError('The study groups could not be updated. The whole-schedule swap was cancelled.');
    }

    // The completing student's own open request names a group they just left, so it is withdrawn with the swap.
    await SwapRequest.updateOne({ student: actor.id, term: term._id, status: 'open', _id: { $ne: request._id } },
      { $set: { status: 'withdrawn', statusChangedAt: now, statusChangedBy: actor.id }, $inc: { __v: 1 } }, { session });

    // Completed only after the entire exchange succeeded; the status condition
    // lets exactly one concurrent completion win (rules 6, 9, 10). `completedWith`
    // and `newGroupNumber` are recorded for the requester's own history (#38);
    // they are never exposed in the matching view (#36).
    const completionDetails = { completedWith: actor.id };
    if (Number.isSafeInteger(requesterNewGroupNumber) && requesterNewGroupNumber >= 1) {
      completionDetails.newGroupNumber = requesterNewGroupNumber;
    }
    const completed = await SwapRequest.updateOne({ _id: request._id, status: 'open' },
      { $set: { status: 'completed', statusChangedAt: now, statusChangedBy: actor.id, ...completionDetails },
        $inc: { __v: 1 } },
      { session });
    if (completed.modifiedCount !== 1) {
      throw new ConflictError('This swap request was completed by someone else. Reload the open requests.');
    }
    return { request: { id: String(request._id), status: 'completed' },
      previousGroupNumber: profile.studyGroup, newGroupNumber: requesterProfile.studyGroup,
      message: `The whole-schedule swap was completed. You are now in group ${requesterProfile.studyGroup} and the other student is in group ${profile.studyGroup}.` };
  });
}
