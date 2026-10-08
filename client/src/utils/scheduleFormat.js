// Shared formatting for schedule views. Times are minutes from midnight (495 → 08:15).
export function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function capitalize(word) {
  return word ? word[0].toUpperCase() + word.slice(1) : '';
}

export function dayList(days) {
  return days.length ? days.map(capitalize).join(', ') : 'None — classes every day';
}

// Flattens resolved courses ({ offering, code, name, groups[{ type, groupNumber, sessions }] })
// into one calendar meeting per session.
export function toMeetings(courses) {
  return courses.flatMap((course) => course.groups.flatMap((group) => group.sessions.map((session, index) => ({
    ...session, code: course.code, name: course.name, type: group.type, groupNumber: group.groupNumber,
    key: `${course.offering}-${group.type}-${index}`,
  }))));
}
