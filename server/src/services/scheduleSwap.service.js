// #34 eligible destination groups for a normal student's whole-schedule swap.
// Viewing only; swap requests themselves arrive in Sprint 2.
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

export async function getSwapOptions(actor) {
  const profile = await StudentProfile.findOne({ user: actor.id }).lean();
  if (!profile) throw new NotFoundError('We could not find your student profile. Contact the Coordinator.');
  if (profile.studentType !== 'normal') {
    throw new ForbiddenError('Whole-schedule swaps are only available to normal students.');
  }

  const term = await findCurrentTerm();
  const result = { term: null, currentGroup: null, courseCodes: [], groups: [], message: '', weekDays: WEEK_DAYS };
  if (!term) return { ...result, message: 'No academic term has been set up yet. Check back once the term is announced.' };
  result.term = { id: String(term._id), academicYear: term.academicYear, season: term.season, swapDeadline: term.swapDeadline ?? null };

  const schedule = await Schedule.findOne({ student: actor.id, term: term._id }).lean();
  if (!schedule?.processedAt) {
    return { ...result, message: 'You need an assigned schedule before you can compare swap groups. A Coordinator assigns your study group.' };
  }

  // Same term, published, any major or semester; the student's own group is excluded.
  const templates = await ScheduleTemplate.find({ term: term._id, isPublished: true, _id: { $ne: schedule.template } }).lean();
  const byId = await loadOfferings([...schedule.entries, ...templates.flatMap((template) => template.entries)]);
  const own = codeSet(await resolveScheduleEntries(schedule.entries, byId));

  const groups = [];
  for (const template of templates) {
    const resolved = await resolveScheduleEntries(template.entries, byId);
    if (!resolved.complete || !sameCodes(own, codeSet(resolved))) continue;
    groups.push({ templateId: String(template._id), major: template.major, semester: template.semester,
      groupNumber: template.groupNumber, ...resolved });
  }
  groups.sort((left, right) => left.major.localeCompare(right.major) || left.semester - right.semester || left.groupNumber - right.groupNumber);

  return { ...result, currentGroup: profile.studyGroup ?? null, courseCodes: [...own].sort(), groups,
    message: groups.length ? '' : 'No other group in this term has exactly the same courses as yours, so there is nothing to swap to right now.' };
}
