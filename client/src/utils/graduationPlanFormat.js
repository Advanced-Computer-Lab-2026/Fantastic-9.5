// Pure helpers for the graduation plan builder (#103). No fetch, no React.
const SEASON_LABELS = { winter: 'Winter', spring: 'Spring', summer: 'Summer' };

export const termKey = (term) => `${term.academicYear}:${term.season}`;
export const termLabel = (term) => `${SEASON_LABELS[term.season]} ${term.academicYear}`;
export const seasonsLabel = (seasons) => seasons.map((season) => SEASON_LABELS[season]).join(', ');

// Assignments map courseId → termKey. Returns the request body terms, in calendar order.
export function toPlanTerms(assignments, terms) {
  return terms
    .map((term) => ({ academicYear: term.academicYear, season: term.season,
      courses: Object.keys(assignments).filter((id) => assignments[id] === termKey(term)) }))
    .filter((term) => term.courses.length);
}

// Credit hours per used term, against that term's limit.
export function termTotals(assignments, terms, courses) {
  const hours = new Map(courses.map((course) => [course.id, course.creditHours]));
  return terms.map((term) => {
    const ids = Object.keys(assignments).filter((id) => assignments[id] === termKey(term));
    return { ...term, key: termKey(term), courseCount: ids.length,
      hours: ids.reduce((sum, id) => sum + (hours.get(id) ?? 0), 0) };
  }).filter((term) => term.courseCount);
}

// Builder assignments (courseId → termKey) from a saved plan, keeping only courses still offered for planning.
export function assignmentsFromPlan(plan, courses) {
  const planned = new Set(courses.map((course) => course.id));
  const assignments = {};
  for (const term of plan.terms) {
    for (const id of term.courses) if (planned.has(id)) assignments[id] = termKey(term);
  }
  return assignments;
}
