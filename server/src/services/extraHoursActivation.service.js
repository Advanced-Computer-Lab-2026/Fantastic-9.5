import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { EXTRA_HOURS_MAX_TOTAL_HOURS, PROBATION_GPA_THRESHOLD } from '../constants/academicRules.js';
import { ConflictError } from '../utils/errors.js';
import { allowanceFor } from './advisingSchedule.service.js';
import { validateProjectCourseSelection } from './bachelorProject.service.js';

export function versionFilter(version) {
  return version === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: version };
}

export async function planExtraHoursActivation(request, session) {
  const profile = await StudentProfile.findOne({ user: request.student, studentType: 'advising' }).session(session).lean();
  if (!profile || profile.academicStanding === 'probation' || profile.gpa >= PROBATION_GPA_THRESHOLD) {
    throw new ConflictError('The student is no longer eligible for extra hours. Contact your Advisor.');
  }
  const term = await AcademicTerm.findById(request.term).select('season').session(session).lean();
  if (!term) throw new ConflictError('The approved academic term is no longer available. Contact your Advisor.');
  const schedule = await Schedule.findOne({ student: request.student, term: request.term }).session(session).lean();
  // A schedule shared for review returns to Draft when the approved courses join it (as with an approved
  // mandatory-course removal), so settlement can never dead-end behind it. A processed one must be reopened.
  if (schedule && (schedule.template || schedule.processedAt)) {
    throw new ConflictError('Your schedule is already processed. Ask your Advisor to reopen it before activating extra hours.');
  }
  const courseIds = request.items.map((item) => item.course);
  const additions = await CourseOffering.find({ term: request.term, isPublished: true, course: { $in: courseIds },
    eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } } })
    .populate('course', 'code name type creditHours prerequisites offeringSeasons').session(session).lean();
  const byCourse = new Map(additions.filter(({ course }) => course?.offeringSeasons.includes(term.season))
    .map((offering) => [String(offering.course._id), offering]));
  if (!courseIds.length || new Set(courseIds.map(String)).size !== courseIds.length
    || courseIds.some((id) => !byCourse.has(String(id)))) {
    throw new ConflictError('An approved course no longer has an eligible published offering. Contact your Advisor.');
  }
  const records = await CourseRecord.find({ student: request.student, status: { $in: ['passed', 'current'] } })
    .select('course status').session(session).lean();
  const passed = new Set(records.filter(({ status }) => status === 'passed').map(({ course }) => String(course)));
  const taken = new Set(records.map(({ course }) => String(course)));
  const selected = await CourseOffering.find({ _id: { $in: (schedule?.entries ?? []).map(({ offering }) => offering) } })
    .populate('course', 'code name type creditHours').session(session).lean();
  const selectedCourses = new Set(selected.map(({ course }) => String(course?._id)));
  const approved = courseIds.map((id) => byCourse.get(String(id)));
  if (schedule?.bachelorProject) {
    validateProjectCourseSelection([...selected, ...approved].map(({ course }) => course));
  }
  for (const { course } of approved) {
    if (selectedCourses.has(String(course._id)) || taken.has(String(course._id))
      || (course.prerequisites ?? []).some((id) => !passed.has(String(id)))) {
      throw new ConflictError(`${course.code} is already selected, taken, or has an unmet prerequisite. Ask your Advisor to review the request.`);
    }
  }
  const activated = await ExtraHoursRequest.find({ student: request.student, term: request.term, decision: 'approved',
    activatedAt: { $ne: null }, revokedAt: null }).select('totalHours').session(session).lean();
  const allowed = allowanceFor(profile).allowedHours;
  const limit = Math.min(EXTRA_HOURS_MAX_TOTAL_HOURS,
    allowed === null ? EXTRA_HOURS_MAX_TOTAL_HOURS : allowed + request.totalHours + activated.reduce((sum, item) => sum + item.totalHours, 0));
  const total = [...selected, ...approved].reduce((sum, { course }) => sum + (course?.creditHours ?? 0), 0);
  if (total > limit) throw new ConflictError('The approved courses would exceed the current credit-hour limit. Contact your Advisor.');
  return { schedule, entries: approved.map(({ _id }) => ({ offering: _id, extraHoursRequest: request._id })) };
}

// Caller must hold a transaction and supply a guard for the settlement path.
export async function activateExtraHours(request, plan, guard, session) {
  const changed = await ExtraHoursRequest.updateOne({ _id: request._id, student: request.student,
    ...guard, ...versionFilter(request.__v ?? 0) }, { $set: { activatedAt: new Date() }, $inc: { __v: 1 } }, { session });
  if (!changed.matchedCount) throw new ConflictError('The approved request changed. Reload it before continuing.');
  const { schedule, entries } = plan;
  // Approved courses enter the draft without assigned slots. Advisors assign groups through the usual seat checks.
  if (!schedule) {
    await Schedule.create([{ student: request.student, term: request.term, entries, lastUpdatedBy: request.student }], { session });
    return;
  }
  const updated = await Schedule.updateOne({ _id: schedule._id, processedAt: null,
    ...versionFilter(schedule.__v ?? 0) }, { $push: { entries: { $each: entries } },
    $set: { lastUpdatedBy: request.student, readyForReviewAt: null, readyForReviewBy: null }, $inc: { __v: 1 } },
  { session, runValidators: true });
  if (!updated.matchedCount) throw new ConflictError('The draft schedule changed. Reload the request before continuing.');
}
