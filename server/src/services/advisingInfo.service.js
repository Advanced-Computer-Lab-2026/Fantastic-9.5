import mongoose from 'mongoose';
import { allowanceFor, getContext } from './advisingSchedule.service.js';
import { projectEligibility, validateProjectCourses } from './bachelorProject.service.js';
import { findCurrentTerm, deriveStatus } from './scheduleWorkflow.service.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export async function advisingInfo(student) {
  const profile = await StudentProfile.findOne({ user: student, studentType: 'advising' }).lean();
  if (!profile) throw new NotFoundError('Advising student not found.');
  const term = await findCurrentTerm();
  const scope = { student, term: term?._id };
  const [schedule, slot, removal, extras, latestAction] = term ? await Promise.all([
    Schedule.findOne(scope).lean(), SlotChangeRequest.exists({ ...scope, status: 'pending' }),
    MandatoryCourseRemovalRequest.exists({ ...scope, decision: null }), ExtraHoursRequest.find({ ...scope, withdrawnAt: null, cancelledAt: null, revokedAt: null }).lean(),
    ScheduleActivity.findOne(scope).sort({ createdAt: -1 }).select('action').lean(),
  ]) : [];
  const extra = extras?.some(r => !r.decision);
  const active = extras?.filter(r => r.decision === 'approved') ?? [];
  const pending = [slot && { type: 'slotChange' }, removal && { label: 'Mandatory course removal' }, extra && { label: 'Extra hours' }].filter(Boolean);
  const { workflowStatus: status, blockingStep } = deriveStatus(profile, schedule, { pending, paymentChoice: active.some(r => !r.activatedAt), deferred: active.some(r => r.activatedAt && r.settlementOption === 'deferred'), settled: active.some(r => r.activatedAt), reopened: latestAction?.action === 'reopened' });
  return { ...allowanceFor(profile), status, blockingStep, ...await projectEligibility(profile),
    season: schedule?.bachelorProject?.season, editable: Boolean(schedule && !schedule.readyForReviewAt && !schedule.processedAt) };
}

export function addProject(student, season, actor) {
  return mongoose.connection.transaction(async session => {
    const { profile, term, schedule } = await getContext(student, actor, session);
    if (!schedule || schedule.processedAt || schedule.readyForReviewAt) throw new ConflictError('Start or reopen a draft before adding the project.');
    if (!(await projectEligibility(profile, session)).eligible) throw new ConflictError('This student does not meet bachelor-project eligibility.');
    await validateProjectCourses(schedule.entries, profile, term._id, session);
    const result = await Schedule.updateOne({ _id: schedule._id, __v: schedule.__v, readyForReviewAt: null, processedAt: null },
      { $set: { entries: schedule.entries, bachelorProject: { season, addedBy: actor.id, addedAt: new Date() }, lastUpdatedBy: actor.id }, $inc: { __v: 1 } },
      { session, runValidators: true });
    if (!result.modifiedCount) throw new ConflictError('The draft changed. Refresh and try again.');
    return { season };
  });
}
