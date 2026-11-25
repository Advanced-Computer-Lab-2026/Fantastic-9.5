// "Suggest plan" on the graduation planner (#103). Places the student's remaining required courses in the
// upcoming terms by prerequisite order and offering season, inside each term's credit-hour limit. Nothing is
// saved: the Advisor edits the suggestion and saves it through the normal create/update rules.
// Courses on locked stops stay where they are, and so do electives already placed (the Advisor picks those).
import { checkPlan, planningContext, requireActiveAdvisor, termLabel } from './graduationPlan.service.js';

const termKey = (term) => `${term.academicYear}:${term.season}`;
const seasonName = (season) => `${season[0].toUpperCase()}${season.slice(1)}`;
const idOf = (course) => String(course._id);
const prerequisiteIds = (course) => (course.prerequisites ?? []).map((item) => String(item._id ?? item));

// Longest chain of remaining courses that wait on each course: placing long chains first leaves room for them.
function chainDepths(courses) {
  const dependents = new Map(courses.map((course) => [idOf(course), []]));
  for (const course of courses) {
    for (const id of prerequisiteIds(course)) dependents.get(id)?.push(idOf(course));
  }
  const depth = new Map();
  const visit = (id, seen = new Set()) => {
    if (depth.has(id)) return depth.get(id);
    if (seen.has(id)) return 0; // a catalogue cycle; never loop
    seen.add(id);
    const value = Math.max(0, ...dependents.get(id).map((next) => 1 + visit(next, seen)));
    depth.set(id, value);
    return value;
  };
  for (const course of courses) visit(idOf(course));
  return depth;
}

export async function suggestPlan(studentId, terms, actor) {
  await requireActiveAdvisor(actor);
  const context = await planningContext(studentId);
  const placeable = new Map([...context.required, ...context.electiveOptions].map((course) => [idOf(course), course]));
  const electiveIds = new Set(context.electiveOptions.map(idOf));
  const given = new Map(terms.map((term) => [termKey(term), term]));

  const stops = context.availableTerms.map((term) => {
    const current = given.get(termKey(term));
    const locked = Boolean(current?.locked);
    const kept = (current?.courses ?? []).filter((id) => placeable.has(id) && (locked || electiveIds.has(id)));
    return { term, locked, courses: kept, hours: kept.reduce((sum, id) => sum + placeable.get(id).creditHours, 0) };
  });
  const kept = new Set(stops.flatMap((stop) => stop.courses));

  // A failed course with an approved exit exam is left out: the exam replaces it.
  const toPlace = context.required.filter((course) => !kept.has(idOf(course)) && !context.exams.has(idOf(course)));
  const depth = chainDepths(toPlace);
  const semester = (course) => course.curriculum.find((entry) => entry.major === context.profile.major)?.semester ?? 99;
  const priority = (left, right) => depth.get(idOf(right)) - depth.get(idOf(left))
    || left.offeringSeasons.length - right.offeringSeasons.length
    || semester(left) - semester(right)
    || left.code.localeCompare(right.code);

  const unplaced = new Map(toPlace.map((course) => [idOf(course), course]));
  const satisfied = new Set(context.satisfied);
  for (const stop of stops) {
    if (!stop.locked) {
      const candidates = [...unplaced.values()]
        .filter((course) => course.offeringSeasons.includes(stop.term.season)
          && prerequisiteIds(course).every((id) => satisfied.has(id)))
        .sort(priority);
      for (const course of candidates) {
        if (stop.hours + course.creditHours > stop.term.creditLimit) continue;
        stop.courses.push(idOf(course));
        stop.hours += course.creditHours;
        unplaced.delete(idOf(course));
      }
    }
    // Courses count as prerequisites only from the next term on.
    for (const id of stop.courses) satisfied.add(id);
  }

  const suggested = stops.filter((stop) => stop.courses.length || stop.locked)
    .map(({ term, locked, courses }) => ({ academicYear: term.academicYear, season: term.season, courses, locked }));
  const openSeasons = new Set(stops.filter((stop) => !stop.locked).map((stop) => stop.term.season));
  const { errors, incomplete } = checkPlan(suggested.filter((term) => term.courses.length), context);

  return {
    terms: suggested,
    unplaced: [...unplaced.values()].map((course) => {
      const missing = prerequisiteIds(course).filter((id) => !satisfied.has(id))
        .map((id) => context.catalogue.get(id)?.code ?? 'a prerequisite');
      let reason = 'No unlocked term had enough credit hours left. Unlock a stop or move a course.';
      if (!course.offeringSeasons.some((season) => openSeasons.has(season))) {
        reason = `Offered only in ${course.offeringSeasons.map(seasonName).join(' and ')}, and no such term is unlocked.`;
      } else if (missing.length) {
        reason = `Needs ${missing.join(', ')} first, which could not be placed early enough.`;
      }
      return { id: idOf(course), code: course.code, name: course.name, failed: context.failed.has(idOf(course)), reason };
    }),
    issues: [...errors, ...incomplete],
    lastTerm: suggested.length ? termLabel(suggested.at(-1)) : null,
  };
}
