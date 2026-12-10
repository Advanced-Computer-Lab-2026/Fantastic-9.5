// Schedule Copilot engine: builds complete, clash-free schedule options for an advising draft and ranks them
// against the student's constraints. Pure and deterministic (no database, no clock, no randomness), so the
// same input always gives the same options. The service validates every option again with the app's own
// draft validation before anyone sees it, and seats are claimed atomically only when an option is applied.
import {
  COPILOT_MAX_COURSE_SETS, COPILOT_MAX_OPTIONAL_CANDIDATES, COPILOT_MAX_OPTIONS, COPILOT_NOTE_CONSTRAINT_WEIGHT,
  COPILOT_OPTION_IDS, COPILOT_SEARCH_NODE_LIMIT, COPILOT_WEIGHTS,
} from '../constants/academicRules.js';
import { sessionsOverlap } from '../utils/timetable.js';

// Timetables kept per course set: enough that three mutually distinct options can usually be found.
const KEPT_PER_SET = 12;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const hoursOf = (courses) => sum(courses.map((course) => course.creditHours));
const byCode = (a, b) => a.code.localeCompare(b.code);

// Groups of one type the student may take: they have sessions and a free seat, or the student already holds them.
function availableGroups(course, type) {
  const groups = course.groups?.[type] ?? [];
  const fixed = course.fixedSlots?.[type];
  if (fixed) return groups.filter((group) => String(group.slotId) === String(fixed));
  return groups.filter((group) => group.sessions?.length
    && (group.remaining > 0 || String(group.slotId) === String(course.currentSlots?.[type])));
}

// Every way to choose one group per required type without the course clashing with itself, or the reason none exists.
export function courseCombos(course) {
  if (!course.requiredTypes?.length) {
    return { combos: [], reason: `${course.code} has no lecture, tutorial or lab groups yet. Ask an Administrator to complete its offering.` };
  }
  let partial = [[]];
  for (const type of course.requiredTypes) {
    const options = availableGroups(course, type);
    if (!options.length) {
      const exists = (course.groups?.[type] ?? []).some((group) => group.sessions?.length);
      return { combos: [], reason: exists
        ? `${course.code} has no ${type} group with free seats. Join the waitlist or ask the Coordinator for a seat.`
        : `${course.code} has no ${type} groups yet. Ask an Administrator to complete its offering.` };
    }
    partial = partial.flatMap((chosen) => options.map((group) => [...chosen, { type, ...group }]));
  }
  const combos = partial.map((groups) => ({
    groups,
    meetings: groups.flatMap((group) => group.sessions.map((session) => ({ ...session, type: group.type }))),
  })).filter(({ meetings }) => meetings.every((a, index) => meetings.slice(index + 1).every((b) => !sessionsOverlap(a, b))));
  return combos.length ? { combos }
    : { combos: [], reason: `${course.code}'s groups always clash with each other. Ask an Administrator to check the offering.` };
}

const clashes = (meetings, others) => meetings.some((a) => others.some((b) => sessionsOverlap(a, b)));

// How well one constraint is met by a timetable: 1 met, -1 missed, null not applicable. Time preferences score the share.
export function constraintSatisfaction(constraint, meetings, courseGroups) {
  const onDay = (meeting) => !constraint.day || meeting.day === constraint.day;
  switch (constraint.kind) {
    case 'dayOff':
    case 'avoidedDay':
      return meetings.some((meeting) => meeting.day === constraint.day) ? -1 : 1;
    case 'preferredDay':
      return meetings.some((meeting) => meeting.day === constraint.day) ? 1 : -1;
    case 'avoidedTimeRange': {
      const inRange = (meeting) => meeting.startMinute < constraint.endMinute && constraint.startMinute < meeting.endMinute;
      if (constraint.day) return meetings.some((meeting) => onDay(meeting) && inRange(meeting)) ? -1 : 1;
      // Every day: the share of campus days that keep the range free ("finish by 4pm on most days").
      const days = [...new Set(meetings.map((meeting) => meeting.day))];
      if (!days.length) return 1;
      const clear = days.filter((day) => !meetings.some((meeting) => meeting.day === day && inRange(meeting))).length;
      return (2 * clear) / days.length - 1;
    }
    case 'preferredTimeRange': {
      const relevant = meetings.filter(onDay);
      if (!relevant.length) return null;
      const inside = relevant.filter((meeting) => meeting.startMinute >= constraint.startMinute && meeting.endMinute <= constraint.endMinute);
      return (2 * inside.length) / relevant.length - 1;
    }
    case 'preferredGroup': {
      const groups = courseGroups.get(String(constraint.course));
      if (!groups) return null;
      return groups.some((group) => group.groupNumber === constraint.groupNumber) ? 1 : -1;
    }
    default:
      return null;
  }
}

const constraintWeight = (constraint) => constraint.weight ?? (constraint.source === 'preference'
  ? Math.max(1, 10 - (constraint.priority ?? 0)) : COPILOT_NOTE_CONSTRAINT_WEIGHT);

// Ranked preferences weigh more the higher they are ranked. Constraints read from one sentence of the note
// share that sentence's weight, so a wish the AI split into several items never outweighs a ranked preference.
export function weightConstraints(constraints) {
  const perQuote = new Map();
  for (const constraint of constraints) {
    if (constraint.source === 'note' && constraint.quote) perQuote.set(constraint.quote, (perQuote.get(constraint.quote) ?? 0) + 1);
  }
  return constraints.map((constraint) => ({
    ...constraint,
    weight: constraint.source === 'preference' ? Math.max(1, 10 - (constraint.priority ?? 0))
      : COPILOT_NOTE_CONSTRAINT_WEIGHT / (constraint.quote ? perQuote.get(constraint.quote) : 1),
  }));
}

// Idle minutes between the first and last class of each day.
function gapMinutes(meetings, weekDays) {
  return sum(weekDays.map((day) => {
    const daily = meetings.filter((meeting) => meeting.day === day).sort((a, b) => a.startMinute - b.startMinute);
    let gaps = 0;
    let end = daily[0]?.endMinute;
    for (const meeting of daily.slice(1)) {
      if (meeting.startMinute > end) gaps += meeting.startMinute - end;
      end = Math.max(end, meeting.endMinute);
    }
    return gaps;
  }));
}

// Score and summary of one complete timetable. `chosen` is [{ course, combo }].
function evaluate(chosen, { constraints, budget, weekDays }) {
  const meetings = chosen.flatMap(({ combo }) => combo.meetings);
  const courseGroups = new Map(chosen.map(({ course, combo }) => [String(course.courseId), combo.groups]));
  const hours = hoursOf(chosen.map(({ course }) => course));
  const met = [];
  const missed = [];
  const notApplicable = [];
  let score = 0;
  for (const constraint of constraints) {
    const satisfaction = constraintSatisfaction(constraint, meetings, courseGroups);
    if (satisfaction === null) { notApplicable.push(constraint.key); continue; }
    score += constraintWeight(constraint) * satisfaction;
    (satisfaction > 0 ? met : missed).push(constraint.key);
  }
  const freeDays = weekDays.filter((day) => !meetings.some((meeting) => meeting.day === day));
  const gaps = gapMinutes(meetings, weekDays);
  const keptSlots = sum(chosen.map(({ course, combo }) => combo.groups
    .filter((group) => String(group.slotId) === String(course.currentSlots?.[group.type] ?? '')).length));
  if (budget) score += COPILOT_WEIGHTS.hoursUsed * (hours / budget);
  score += sum(chosen.filter(({ course }) => course.fromCandidates)
    .map(({ course }) => COPILOT_WEIGHTS.curriculum * Math.max(0, 10 - (course.recommendedSemester ?? 10))));
  score += COPILOT_WEIGHTS.freeDay * freeDays.length + COPILOT_WEIGHTS.gapHour * (gaps / 60) + COPILOT_WEIGHTS.keptSlot * keptSlots;
  return {
    score: Math.round(score * 100) / 100,
    summary: {
      creditHours: hours,
      daysOnCampus: weekDays.length - freeDays.length,
      freeDays,
      earliestStart: meetings.length ? Math.min(...meetings.map((meeting) => meeting.startMinute)) : null,
      latestEnd: meetings.length ? Math.max(...meetings.map((meeting) => meeting.endMinute)) : null,
      gapMinutes: gaps,
      met, missed, notApplicable,
    },
  };
}

// All subsets of `candidates` whose hours fit in `room`, best first by credit hours and curriculum order.
function courseSubsets(candidates, room) {
  const subsets = [];
  const visit = (index, chosen, hours) => {
    if (index === candidates.length) { subsets.push(chosen); return; }
    const course = candidates[index];
    if (hours + course.creditHours <= room) visit(index + 1, [...chosen, course], hours + course.creditHours);
    visit(index + 1, chosen, hours);
  };
  visit(0, [], 0);
  const setScore = (subset) => hoursOf(subset)
    + sum(subset.map((course) => COPILOT_WEIGHTS.curriculum * Math.max(0, 10 - (course.recommendedSemester ?? 10))));
  const key = (subset) => subset.map((course) => course.code).sort().join('|');
  return subsets.sort((a, b) => setScore(b) - setScore(a) || key(a).localeCompare(key(b)));
}

// The best few clash-free group choices for one set of courses (depth-first, fewest choices first).
function bestAssignments(setCourses, combosById, context, counter) {
  const ordered = [...setCourses].sort((a, b) => combosById.get(a.courseId).length - combosById.get(b.courseId).length
    || a.code.localeCompare(b.code));
  const best = [];
  const visit = (index, chosen, meetings) => {
    if (counter.nodes >= COPILOT_SEARCH_NODE_LIMIT) { counter.truncated = true; return; }
    counter.nodes += 1;
    if (index === ordered.length) {
      const result = { chosen: [...chosen], ...evaluate(chosen, context) };
      best.push(result);
      best.sort(compareResults);
      if (best.length > KEPT_PER_SET) best.pop();
      return;
    }
    const course = ordered[index];
    for (const combo of combosById.get(course.courseId)) {
      if (clashes(combo.meetings, meetings)) continue;
      chosen.push({ course, combo });
      visit(index + 1, chosen, [...meetings, ...combo.meetings]);
      chosen.pop();
    }
  };
  visit(0, [], []);
  return best;
}

function signature(result) {
  return result.chosen.map(({ course, combo }) => `${course.code}:${combo.groups.map((group) => group.slotId).join(',')}`).sort().join(';');
}
const setKeyOf = (result) => result.chosen.map(({ course }) => course.code).sort().join('|');

function compareResults(a, b) {
  return b.score - a.score
    || b.summary.creditHours - a.summary.creditHours
    || a.summary.daysOnCampus - b.summary.daysOnCampus
    || signature(a).localeCompare(signature(b));
}

// Number of (course, type) group choices that differ between two timetables with the same courses.
function slotDifferences(a, b) {
  const slotsOf = (result) => new Set(result.chosen.flatMap(({ course, combo }) =>
    combo.groups.map((group) => `${course.courseId}:${group.type}:${group.slotId}`)));
  const left = slotsOf(a);
  const right = slotsOf(b);
  return [...left].filter((slot) => !right.has(slot)).length;
}

// A required pair that can never be timetabled together, for the "no option" explanation.
function clashingPair(required, combosById) {
  for (let i = 0; i < required.length; i += 1) {
    for (let j = i + 1; j < required.length; j += 1) {
      const left = combosById.get(required[i].courseId);
      const right = combosById.get(required[j].courseId);
      if (left.every((a) => right.every((b) => clashes(a.meetings, b.meetings)))) return [required[i].code, required[j].code].sort();
    }
  }
  return null;
}

// The single option that is strictly best by `value`, or null on a tie.
function strictlyBest(options, value) {
  const best = Math.max(...options.map(value));
  const winners = options.filter((option) => value(option) === best);
  return winners.length === 1 ? winners[0] : null;
}

function tagOptions(options) {
  if (!options.length) return;
  options[0].tags.push('bestMatch');
  if (options.length < 2) return;
  const mostHours = strictlyBest(options, (option) => option.summary.creditHours);
  if (mostHours) mostHours.tags.push('mostHours');
  const mostCompact = strictlyBest(options, (option) => option.summary.freeDays.length * 100000 - option.summary.gapMinutes);
  if (mostCompact) mostCompact.tags.push('mostCompact');
}

function toOption(result, index) {
  return {
    optionId: COPILOT_OPTION_IDS[index],
    tags: [],
    score: result.score,
    courses: result.chosen.map(({ course, combo }) => ({
      courseId: String(course.courseId), offeringId: String(course.offeringId), code: course.code, name: course.name,
      creditHours: course.creditHours, role: course.role, extraHoursRequest: course.extraHoursRequest ?? null,
      groups: [...combo.groups].sort((a, b) => course.requiredTypes.indexOf(a.type) - course.requiredTypes.indexOf(b.type))
        .map(({ type, slotId, groupNumber, sessions }) => ({ type, slotId: String(slotId), groupNumber, sessions })),
    })).sort(byCode),
    summary: result.summary,
    warnings: [],
  };
}

/**
 * courses: [{ courseId, offeringId, code, name, creditHours, role: mandatory|locked|kept|optional, recommendedSemester,
 *   extraHoursRequest, fixedSlots, currentSlots, requiredTypes, groups: { lecture: [{ slotId, groupNumber, sessions, remaining }] } }]
 * constraints: enabled constraints ({ key, source, priority, kind, day, startMinute, endMinute, course, groupNumber })
 * allowance: { allowedHours (null when undefined), extraHours, onProbation }
 * Returns { options, reasons, warnings, stats: { courseSetsTried, nodesVisited, truncated } }.
 */
export function generateOptions({ courses, constraints = [], allowance, settings = {}, weekDays }) {
  const keepExisting = settings.keepExistingCourses !== false;
  constraints = weightConstraints(constraints);
  const stats = { courseSetsTried: 0, nodesVisited: 0, truncated: false };
  const warnings = [];
  const isRequired = (course) => course.role === 'mandatory' || course.role === 'locked' || (keepExisting && course.role === 'kept');
  const required = courses.filter(isRequired).sort(byCode);
  const done = (reasons) => ({ options: [], reasons, warnings, stats });

  const budget = allowance.allowedHours === null || allowance.allowedHours === undefined
    ? null : allowance.allowedHours + (allowance.extraHours ?? 0);
  const requiredHours = hoursOf(required);
  if (budget !== null && requiredHours > budget) {
    return done([`The required courses need ${requiredHours} credit hours but only ${budget} are allowed. `
      + `Request a mandatory-course removal${allowance.onProbation ? '' : ' or extra hours'} first.`]);
  }

  const combosById = new Map();
  const reasons = [];
  for (const course of courses) {
    const { combos, reason } = courseCombos(course);
    combosById.set(course.courseId, combos);
    if (reason && isRequired(course)) reasons.push(reason);
  }
  if (reasons.length) return done(reasons);

  let candidates = [];
  if (budget === null) {
    warnings.push('No credit-hour allowance is defined for this semester, so Copilot only placed the required courses.');
  } else {
    candidates = courses.filter((course) => !isRequired(course) && combosById.get(course.courseId).length)
      .sort((a, b) => (a.recommendedSemester ?? 99) - (b.recommendedSemester ?? 99) || a.code.localeCompare(b.code))
      .slice(0, COPILOT_MAX_OPTIONAL_CANDIDATES)
      .map((course) => ({ ...course, fromCandidates: true }));
  }
  const subsets = courseSubsets(candidates, budget === null ? 0 : budget - requiredHours);
  if (!required.length && subsets.every((subset) => !subset.length)) {
    return done(['There are no courses this student can take this term. Check the offerings and the student\'s record.']);
  }

  const context = { constraints, budget, weekDays };
  const counter = { nodes: 0, truncated: false };
  const pool = [];
  let successfulSets = 0;
  for (const subset of subsets) {
    if (successfulSets >= COPILOT_MAX_COURSE_SETS || counter.truncated) break;
    const setCourses = [...required, ...subset];
    if (!setCourses.length) continue;
    stats.courseSetsTried += 1;
    const found = bestAssignments(setCourses, combosById, context, counter);
    if (found.length) { successfulSets += 1; pool.push(...found); }
  }
  stats.nodesVisited = counter.nodes;
  stats.truncated = counter.truncated;
  if (counter.truncated) {
    warnings.push(`Copilot checked the first ${COPILOT_SEARCH_NODE_LIMIT.toLocaleString('en-US')} combinations; there may be other valid options.`);
  }

  if (!pool.length) {
    const pair = clashingPair(required, combosById);
    return done([pair ? `${pair[0]} and ${pair[1]} cannot be timetabled together without a clash.`
      : 'The required courses cannot be timetabled together without a clash.']);
  }

  pool.sort(compareResults);
  const picked = [];
  for (const result of pool) {
    if (picked.length >= COPILOT_MAX_OPTIONS) break;
    // Different courses, or at least two different groups (one when the timetable has a single group).
    const needed = Math.min(2, result.chosen.reduce((total, { combo }) => total + combo.groups.length, 0));
    const distinct = picked.every((other) => setKeyOf(other) !== setKeyOf(result) || slotDifferences(other, result) >= needed);
    if (distinct) picked.push(result);
  }
  const options = picked.map(toOption);
  tagOptions(options);
  return { options, reasons: [], warnings, stats };
}
