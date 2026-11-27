// Placement rules for the graduation planner (#103), mirrored from checkPlan in graduationPlan.service.js so the
// line can light up before anything is saved. The server checks every rule again on save and submit.
// Pure functions: no fetch, no React. `plan` is { assignments: courseId → stopKey }.
import { seasonsLabel, termKey, termLabel } from './graduationPlanFormat.js';

export const COURSE_GROUPS = [
  { id: 'core', label: 'Core', types: ['core'] },
  { id: 'gened', label: 'General education', types: ['huma'] },
  { id: 'elective', label: 'Electives', types: ['elective'] },
];

// Everything the rules look up, built once per planning-options response.
export function planIndex(options) {
  const stops = options.terms.map((term, index) => ({ ...term, key: termKey(term), index }));
  const courses = [...options.requiredCourses, ...options.electiveOptions];
  return {
    stops,
    stopByKey: new Map(stops.map((stop) => [stop.key, stop])),
    courses,
    courseById: new Map(courses.map((course) => [course.id, course])),
    required: options.requiredCourses,
    electives: options.electiveOptions,
    electivesNeeded: options.electivesNeeded,
  };
}

export const coursesAt = (index, plan, stopKey) =>
  index.courses.filter((course) => plan.assignments[course.id] === stopKey);

export const stopHours = (index, plan, stopKey) =>
  coursesAt(index, plan, stopKey).reduce((sum, course) => sum + course.creditHours, 0);

export const electivesPlaced = (index, plan) => index.electives.filter((course) => plan.assignments[course.id]);

// A failed course whose approved exit exam replaces it: it may stay off the line and still counts as done.
const coveredByExam = (course, plan) => Boolean(course?.approvedExitExam) && !plan.assignments[course.id];

const hasPublishedOffering = (course, stop) =>
  !stop.publishedCourseIds || stop.publishedCourseIds.includes(course.id);

// Can `course` go to `stop`? Returns { ok, reason, here }. Hard blocks: unavailable season or publication,
// a prerequisite not placed in an earlier term, a placed course that needs this one earlier, the credit cap,
// and a full set of elective seats.
export function checkPlacement(index, plan, course, stop) {
  const from = plan.assignments[course.id];
  if (!course.offeringSeasons.includes(stop.season)) {
    return { ok: false, reason: `Offered in ${seasonsLabel(course.offeringSeasons)} only` };
  }
  if (!hasPublishedOffering(course, stop)) return { ok: false, reason: 'No published offering in this term' };
  if (from === stop.key) return { ok: true, here: true, reason: 'Placed here' };
  for (const prerequisite of course.prerequisites) {
    if (prerequisite.completed || coveredByExam(index.courseById.get(prerequisite.id), plan)) continue;
    const at = index.stopByKey.get(plan.assignments[prerequisite.id]);
    if (!at || at.index >= stop.index) return { ok: false, reason: `Needs ${prerequisite.code} in an earlier term` };
  }
  for (const other of index.courses) {
    const at = index.stopByKey.get(plan.assignments[other.id]);
    if (at && at.index <= stop.index && other.prerequisites.some((item) => item.id === course.id)) {
      return { ok: false, reason: `${other.code} needs it earlier` };
    }
  }
  const hours = stopHours(index, plan, stop.key) + course.creditHours;
  if (hours > stop.creditLimit) return { ok: false, reason: `Over cap: ${hours} / ${stop.creditLimit} cr` };
  if (course.type === 'elective' && !from && electivesPlaced(index, plan).length >= index.electivesNeeded) {
    return { ok: false, reason: 'All elective seats are filled' };
  }
  return { ok: true, reason: '' };
}

// "What fits here?": unplaced courses offered that term, prerequisites met, within the remaining credits.
export function whatFits(index, plan, stop) {
  return index.courses.filter((course) => !plan.assignments[course.id] && checkPlacement(index, plan, course, stop).ok);
}

// Stops that accept a course, for the seat picker.
export const acceptingStops = (index, plan, course) =>
  index.stops.filter((stop) => checkPlacement(index, plan, course, stop).ok);

// Problems in what is already placed (a saved draft may predate a catalogue change): availability, order and cap.
function placedProblems(index, plan) {
  const problems = [];
  for (const stop of index.stops) {
    const here = coursesAt(index, plan, stop.key);
    const hours = here.reduce((sum, course) => sum + course.creditHours, 0);
    if (hours > stop.creditLimit) problems.push(`${termLabel(stop)} is over its cap (${hours} / ${stop.creditLimit} cr).`);
    for (const course of here) {
      if (!course.offeringSeasons.includes(stop.season)) problems.push(`${course.code} is not offered in ${termLabel(stop)}.`);
      else if (!hasPublishedOffering(course, stop)) problems.push(`${course.code} has no published offering in ${termLabel(stop)}.`);
      for (const prerequisite of course.prerequisites) {
        if (prerequisite.completed || coveredByExam(index.courseById.get(prerequisite.id), plan)) continue;
        const at = index.stopByKey.get(plan.assignments[prerequisite.id]);
        if (!at || at.index >= stop.index) problems.push(`${course.code} needs ${prerequisite.code} in an earlier term.`);
      }
    }
  }
  return problems;
}

// #107: submit only when every remaining course is placed, or the only unplaced one is a failed course with an
// approved exit exam, the elective seats are filled, and nothing placed breaks a rule.
export function submitReadiness(index, plan) {
  const unplaced = index.required.filter((course) => !plan.assignments[course.id]);
  const examCovered = unplaced.filter((course) => course.failed && course.approvedExitExam);
  const missing = unplaced.filter((course) => !examCovered.includes(course));
  const electives = electivesPlaced(index, plan).length;
  const problems = placedProblems(index, plan);
  return {
    missing, examCovered, electives, problems,
    ready: missing.length === 0 && examCovered.length <= 1 && electives === index.electivesNeeded && problems.length === 0,
  };
}

// Request terms for save and suggestion: calendar order, empty stops left out.
export function planTerms(index, plan) {
  return index.stops
    .map((stop) => ({ academicYear: stop.academicYear, season: stop.season,
      courses: coursesAt(index, plan, stop.key).map((course) => course.id) }))
    .filter((term) => term.courses.length);
}

// Planner state from saved or suggested terms, keeping only courses still open for planning.
export function planFromTerms(index, terms = []) {
  const assignments = {};
  for (const term of terms) {
    const key = termKey(term);
    if (!index.stopByKey.has(key)) continue;
    for (const id of term.courses) if (index.courseById.has(id)) assignments[id] = key;
  }
  return { assignments };
}

// The terminal stop: graduation follows the last term with a course.
export function graduationAfter(index, plan) {
  const used = index.stops.filter((stop) => coursesAt(index, plan, stop.key).length);
  return used.at(-1) ?? null;
}

// The exit-exam circle under the line (#103, #108): shown while the student's single remaining failed course
// (`examData.course`, from the exit-exam options) is not placed in a term. Once it is placed the circle is gone,
// because the course is planned like any other. Its status is the latest request for it.
export function examBranch(index, plan, examData) {
  const course = examData?.course;
  if (!course || plan.assignments[course.id]) return null;
  const request = examData.requests.find((item) => item.course.id === course.id) ?? null;
  return { id: course.id, code: course.code, status: request?.status ?? 'none' };
}

// True when no stop on the line accepts `course` right now: the case #108 allows an exit exam for.
export const fitsNowhere = (index, plan, course) =>
  index.stops.every((stop) => !checkPlacement(index, plan, course, stop).ok);
