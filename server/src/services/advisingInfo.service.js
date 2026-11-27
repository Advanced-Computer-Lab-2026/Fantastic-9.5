import { loadStudentWorkflows } from './studentWorkflowRows.service.js';
import mongoose from 'mongoose';
import { allowanceFor, getContext } from './advisingSchedule.service.js';
import { projectEligibility, validateProjectCourses } from './bachelorProject.service.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { Schedule } from '../models/Schedule.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export async function advisingInfo(student) {
  const profile = await StudentProfile.findOne({ user: student, studentType: 'advising' }).lean();
  if (!profile) throw new NotFoundError('Advising student not found.');
  const term = await findCurrentTerm();
  const workflows = await loadStudentWorkflows([profile], term);
  const { workflowStatus: status, blockingStep, schedule } = workflows.get(String(student)) ?? getWorkflow(profile, null);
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
