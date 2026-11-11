import mongoose from 'mongoose';
import { Schedule } from '../models/Schedule.js';
import { BadRequestError, ConflictError } from '../utils/errors.js';
import { getContext, getDraft } from './advisingSchedule.service.js';
import { collectProcessingBlockers, collectValidationIssues } from './advisingValidation.service.js';
import { recordScheduleActivity } from './scheduleActivity.service.js';

// The schedule version makes concurrent edits and repeated transitions conflict. Activity
// is committed with the transition; neither action changes the already reserved seats.
async function transition(studentId, expectedVersion, actor, action, reason = null) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const { profile, term, schedule } = await getContext(studentId, actor, session);
      if (!schedule) throw new ConflictError('Create a draft schedule first.');
      if ((schedule.__v ?? 0) !== expectedVersion) {
        throw new ConflictError('This schedule changed in another session. Reload it and try again.');
      }
      if (action === 'reopened') {
        if (!schedule.processedAt) throw new ConflictError('Only a processed schedule can be reopened.');
      } else {
        if (schedule.processedAt) throw new ConflictError('This schedule is already processed. Reopen it before making changes.');
        if (action === 'ready' && schedule.readyForReviewAt) {
          throw new ConflictError('This schedule is already Ready for Student Review.');
        }
        const issues = await collectValidationIssues(profile, term, schedule, session);
        const blockers = issues.filter((issue) => issue.severity === 'blocking');
        if (action === 'processed') blockers.push(...await collectProcessingBlockers(profile.user, term._id, session));
        if (blockers.length) {
          throw new ConflictError('Resolve the blocking issues before continuing.', blockers.map((issue) => issue.message));
        }
      }

      const now = new Date();
      const fields = action === 'ready' ? { readyForReviewAt: now, readyForReviewBy: actor.id }
        : action === 'processed' ? { processedAt: now, processedBy: actor.id }
          : { readyForReviewAt: null, readyForReviewBy: null, processedAt: null, processedBy: null };
      const updated = await Schedule.findOneAndUpdate({
        _id: schedule._id, __v: expectedVersion,
        readyForReviewAt: schedule.readyForReviewAt ?? null, processedAt: schedule.processedAt ?? null,
      }, { $set: { ...fields, lastUpdatedBy: actor.id }, $inc: { __v: 1 } }, { new: true, runValidators: true, session });
      if (!updated) throw new ConflictError('This schedule changed in another session. Reload it and try again.');
      if (action !== 'ready') {
        await recordScheduleActivity({ studentId, termId: term._id, action, actor, reopenReason: reason,
          processedSchedule: action === 'reopened' ? schedule : null }, { session });
      }
      result = await getDraft(studentId, actor, session);
    });
    return result;
  } finally { await session.endSession(); }
}

export const markReadyForReview = (studentId, expectedVersion, actor) => transition(studentId, expectedVersion, actor, 'ready');
export const processSchedule = (studentId, expectedVersion, actor) => transition(studentId, expectedVersion, actor, 'processed');

export function reopenSchedule(studentId, expectedVersion, reason, actor) {
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) {
    throw new BadRequestError('Provide a reopening reason of up to 500 characters.');
  }
  return transition(studentId, expectedVersion, actor, 'reopened', reason.trim());
}
