// "Suggest plan" on the graduation planner (#103). Places the student's remaining required courses in the
// upcoming terms by prerequisite order and offering season, inside each term's credit-hour limit. Nothing is
// saved: the Advisor edits the suggestion and saves it through the normal create/update rules.
// Electives already placed stay where they are (the Advisor picks those); every required course is placed again.
import { checkPlan, hasPublishedOffering, planningContext, requireActiveAdvisor, termLabel } from './graduationPlan.service.js';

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

  const droppedElectives = [];
  const stops = context.availableTerms.map((term) => {
    const kept = (given.get(termKey(term))?.courses ?? []).filter(id => {
      const course = placeable.get(id);
      if (!course || !electiveIds.has(id)) return false;
      if (hasPublishedOffering(course, term)) return true;
      droppedElectives.push(`${course.code} was removed from ${termLabel(term)} because it has no published offering there.`);
      return false;
    });
    return { term, courses: kept, hours: kept.reduce((sum, id) => sum + placeable.get(id).creditHours, 0) };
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
    const candidates = [...unplaced.values()]
      .filter((course) => course.offeringSeasons.includes(stop.term.season)
        && hasPublishedOffering(course, stop.term)
        && prerequisiteIds(course).every((id) => satisfied.has(id)))
      .sort(priority);
    for (const course of candidates) {
      if (stop.hours + course.creditHours > stop.term.creditLimit) continue;
      stop.courses.push(idOf(course));
      stop.hours += course.creditHours;
      unplaced.delete(idOf(course));
    }
    // Courses count as prerequisites only from the next term on.
    for (const id of stop.courses) satisfied.add(id);
  }

  const suggested = stops.filter((stop) => stop.courses.length)
    .map(({ term, courses }) => ({ academicYear: term.academicYear, season: term.season, courses }));
  const openSeasons = new Set(stops.map((stop) => stop.term.season));
  const { errors, incomplete } = checkPlan(suggested, context);

  return {
    terms: suggested,
    unplaced: [...unplaced.values()].map((course) => {
      const missing = prerequisiteIds(course).filter((id) => !satisfied.has(id))
        .map((id) => context.catalogue.get(id)?.code ?? 'a prerequisite');
      let reason = 'No upcoming term had enough credit hours left. Move a course to make room.';
      if (!course.offeringSeasons.some((season) => openSeasons.has(season))) {
        reason = `Offered only in ${course.offeringSeasons.map(seasonName).join(' and ')}, and no upcoming term is in that season.`;
      } else if (!stops.some(({ term }) => course.offeringSeasons.includes(term.season) && hasPublishedOffering(course, term))) {
        reason = 'No published offering is available in the configured terms that match this course’s seasons.';
      } else if (missing.length) {
        reason = `Needs ${missing.join(', ')} first, which could not be placed early enough.`;
      }
      return { id: idOf(course), code: course.code, name: course.name, failed: context.failed.has(idOf(course)), reason };
    }),
    droppedElectives,
    issues: [...errors, ...incomplete],
    lastTerm: suggested.length ? termLabel(suggested.at(-1)) : null,
  };
}
