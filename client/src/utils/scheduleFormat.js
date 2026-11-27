// Teaching week order, Saturday to Thursday (mirrors server WEEK_DAYS).
export const WEEK_DAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday'];

// Shared formatting for schedule views. Times are minutes from midnight (495 → 08:15).
export function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

// An empty weekly session for the offering forms.
export const blankSession = () => ({ day: WEEK_DAYS[0], startMinute: null, endMinute: null, room: '' });

// "08:15" from a time input → minutes from midnight (495); null when empty.
export function minutesFromTime(value) {
  const match = /^(\d{2}):(\d{2})/.exec(value ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function capitalize(word) {
  return word ? word[0].toUpperCase() + word.slice(1) : '';
}

export function dayList(days) {
  return days.length ? days.map(capitalize).join(', ') : 'None — classes every day';
}

// A shared hour range keeps different timetables on the same vertical scale.
export function weekHourRange(meetings) {
  if (!meetings.length) return { startHour: 8, endHour: 17 };
  const startHour = Math.floor(Math.min(...meetings.map((meeting) => meeting.startMinute)) / 60);
  const endHour = Math.max(startHour + 1, Math.ceil(Math.max(...meetings.map((meeting) => meeting.endMinute)) / 60));
  return { startHour, endHour };
}

// Flattens resolved courses ({ offering, code, name, groups[{ type, groupNumber, sessions }] })
// into one calendar meeting per session.
export function toMeetings(courses) {
  return courses.flatMap((course) => course.groups.flatMap((group) => group.sessions.map((session, index) => ({
    ...session, code: course.code, name: course.name, type: group.type, groupNumber: group.groupNumber,
    key: `${course.offering}-${group.type}-${index}`,
  }))));
}

// "Sat 08:15–09:45 (C7.01), Mon 10:00–11:30 (C7.02)" for a slot's weekly sessions.
export function sessionsLabel(sessions) {
  return sessions.map((session) => `${capitalize(session.day).slice(0, 3)} ${timeLabel(session.startMinute)}–${timeLabel(session.endMinute)} (${session.room})`).join(', ');
}

// Every schedule workflow status the server reports, by what it means for the reader:
// done, in progress, waiting on someone's decision or the student's choice, or not started / ended.
export const WORKFLOW_STATUS_TONES = {
  'Schedule Assigned': 'done', Processed: 'done', 'Swap Completed': 'done', 'Deferred to Next Installment': 'done',
  Draft: 'progress', 'Ready for Student Review': 'progress', 'Ready to Process': 'progress', Reopened: 'progress',
  'Swap Request Open': 'progress',
  'Pending Approval': 'waiting', 'Change Request Pending': 'waiting', 'Awaiting Payment Choice': 'waiting',
  'Not Started': 'neutral', 'Swap Expired': 'neutral',
};
const TONE_BADGES = { done: 'badge-mint', progress: 'badge-butter', waiting: 'badge-waiting', neutral: 'badge-cloud' };
export const workflowTone = (status) => WORKFLOW_STATUS_TONES[status] ?? 'neutral';
export const workflowBadge = (status) => TONE_BADGES[workflowTone(status)];
