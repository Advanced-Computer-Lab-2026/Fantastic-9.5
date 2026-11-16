// #34 eligible destination groups for a normal student's whole-schedule swap.
// Viewing only; #35 swap requests live in swapRequest.service.js.
import { Schedule } from '../models/Schedule.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { WEEK_DAYS } from '../constants/academicRules.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

function codeSet(resolved) {
  return new Set(resolved.courses.map((course) => course.code));
}

function sameCodes(left, right) {
  return left.size === right.size && [...left].every((code) => right.has(code));
}

// The whole-schedule swap gate: the student must have a profile and be a normal
// student. Every swap flow starts here, so the rule lives in one place.
export async function loadNormalStudentProfile(actor) {
  const profile = await StudentProfile.findOne({ user: actor.id }).lean();
  if (!profile) throw new NotFoundError('We could not find your student profile. Contact the Coordinator.');
  if (profile.studentType !== 'normal') {
    throw new ForbiddenError('Whole-schedule swaps are only available to normal students.');
  }
  return profile;
}

// Loads the student profile (normal students only) and the current term. The schedule
// is optional: callers decide how an unassigned schedule is presented.
export async function loadSwapContext(actor) {
  const profile = await loadNormalStudentProfile(actor);
  const term = await findCurrentTerm();
  const schedule = term ? await Schedule.findOne({ student: actor.id, term: term._id }).lean() : null;
  return { profile, term, schedule };
}

// Published templates of the term whose registered course-code set exactly matches the
// student's own subjects (#34), each with its complete resolved weekly schedule.
// Pass a transaction `session` when the read belongs to a transaction.
export async function findEligibleGroups(term, schedule, session = null) {
  let query = ScheduleTemplate.find({ term: term._id, isPublished: true, _id: { $ne: schedule.template } });
  if (session) query = query.session(session);
  const templates = await query.lean();
  const byId = await loadOfferings([...schedule.entries, ...templates.flatMap((template) => template.entries)], session);
  const ownResolved = await resolveScheduleEntries(schedule.entries, byId);
  const own = codeSet(ownResolved);

  const groups = [];
  for (const template of templates) {
    const resolved = await resolveScheduleEntries(template.entries, byId);
    if (!resolved.complete || !sameCodes(own, codeSet(resolved))) continue;
    groups.push({ templateId: String(template._id), major: template.major, semester: template.semester,
      groupNumber: template.groupNumber, ...resolved });
  }
  groups.sort((left, right) => left.major.localeCompare(right.major) || left.semester - right.semester || left.groupNumber - right.groupNumber);
  return { groups, courseCodes: [...own].sort(), own: ownResolved };
}

// Response shape for the empty/no-schedule branches; the status fields stay untouched.
export function swapViews(term, currentGroup, { message = '', groups = [], courseCodes = [] } = {}) {
  return { term, currentGroup, courseCodes, groups, message, weekDays: WEEK_DAYS };
}

export async function getSwapOptions(actor) {
  const { profile, term, schedule } = await loadSwapContext(actor);
  const result = swapViews(term && { id: String(term._id), academicYear: term.academicYear, season: term.season, swapDeadline: term.swapDeadline ?? null },
    schedule?.processedAt ? profile.studyGroup ?? null : null);
  if (!term) return { ...result, message: 'No academic term has been set up yet. Check back once the term is announced.' };
  if (!schedule?.processedAt) {
    return { ...result, message: 'You need an assigned schedule before you can compare swap groups. A Coordinator assigns your study group.' };
  }
  const { groups, courseCodes } = await findEligibleGroups(term, schedule);
  return { ...result, courseCodes, groups,
    message: groups.length ? '' : 'No other group in this term has exactly the same courses as yours, so there is nothing to swap to right now.' };
}
