function betterGpa(left, right) {
  const valid = (gpa) => Number.isFinite(gpa) && gpa >= 0.7 && gpa <= 5;
  if (!valid(left)) return valid(right) ? 1 : 0;
  return valid(right) ? left - right : -1;
}

export function allocateBachelorProjects(projects, students, priority = 'hours-first') {
  const seats = new Map(projects.map(({ id, capacity }) => [id, capacity]));
  const assignments = new Map();
  const outcomes = new Map(students.map(({ id }) => [id, []]));
  const maxRank = students.reduce((maximum, student) => Math.max(maximum, student.choices.length), 0);
  const priorityLabel = priority === 'gpa-first' ? 'better GPA, then completed hours' : 'more completed hours, then better GPA';
  const compare = (a, b) => {
    const hours = b.hours - a.hours;
    const gpa = betterGpa(a.gpa, b.gpa);
    return (priority === 'gpa-first' ? gpa || hours : hours || gpa) || a.id.localeCompare(b.id, 'en');
  };
  for (let index = 0; index < maxRank; index++) {
    const requests = new Map();
    for (const student of students) {
      if (assignments.has(student.id)) continue;
      const project = student.choices[index];
      if (!project) continue;
      if (!seats.has(project) || !student.eligible.has(project)) {
        outcomes.get(student.id).push(`Choice ${index + 1} was unavailable or you no longer qualified.`);
        continue;
      }
      const applicants = requests.get(project);
      if (applicants) applicants.push(student);
      else requests.set(project, [student]);
    }
    for (const [project, applicants] of requests) {
      let remaining = seats.get(project);
      const openSeats = remaining;
      applicants.sort(compare);
      for (const student of applicants) {
        if (remaining > 0) {
          assignments.set(student.id, { student: student.id, project, rank: index + 1,
            explanation: [...outcomes.get(student.id), `You received choice ${index + 1} under the published allocation policy.`].join(' ') });
          remaining--;
        } else {
          outcomes.get(student.id).push(openSeats === 0
            ? `Choice ${index + 1} filled in an earlier preference round.`
            : `Choice ${index + 1} filled after ${applicants.length} applicants competed for ${openSeats} remaining seat(s). This round prioritized ${priorityLabel}, then a stable tie-breaker.`);
        }
      }
      seats.set(project, remaining);
    }
  }
  return [...students].sort((a, b) => a.id.localeCompare(b.id, 'en')).map(({ id }) => assignments.get(id) ?? {
    student: id, project: null, rank: null,
    explanation: [...outcomes.get(id), 'None of your submitted choices could be assigned. Contact the program coordinator for next steps.'].join(' '),
  });
}
