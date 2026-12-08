// Labels and badge tones for group waitlists and graduation-priority seating.
import { capitalize, sessionsLabel, timeLabel } from './scheduleFormat.js';

export const WAITLIST_STATUS_BADGES = {
  waiting: 'badge-waiting', enrolled: 'badge-mint', left: 'badge-cloud', cancelled: 'badge-cloud', expired: 'badge-coral',
};

// "Tutorial 03": the short group name used across the seating screens.
export const groupLabel = (type, groupNumber) => `${capitalize(type)} ${String(groupNumber ?? '—').padStart(2, '0')}`;

export const seatsLabel = (group) => (group.remainingCapacity > 0
  ? `${group.remainingCapacity} of ${group.capacity} seats free`
  : `Full (${group.capacity} seats)`);

// "3 seats" / "1 seat" for availability badges.
export const seatCount = (count) => `${count} seat${count === 1 ? '' : 's'}`;

export const groupTimes = (group) => (group?.sessions?.length ? sessionsLabel(group.sessions) : 'No sessions');

// One meeting per entry: { key, time: "Thu 14:00–16:00", room: "B2.204" }, for rows that show time and room apart.
export const meetings = (group) => (group?.sessions ?? []).map((session, index) => ({
  key: `${session.day}-${session.startMinute}-${index}`,
  time: `${capitalize(session.day).slice(0, 3)} ${timeLabel(session.startMinute)}–${timeLabel(session.endMinute)}`,
  room: session.room || '—',
}));

// "Wed 12:00–13:30 · C4.102" for one-line summaries; several meetings are joined with commas.
export const meetingLine = (group) => {
  const list = meetings(group);
  return list.length ? list.map((item) => `${item.time} · ${item.room}`).join(', ') : 'No sessions';
};

export const termLabel = (term) => (term ? `${capitalize(term.season)} ${term.academicYear}` : 'Term unavailable');

export const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '');

// "Today 09:12", "8 Dec 09:12" or "8 Dec 2025 09:12": compact timestamps for tables.
export const shortDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) return `Today ${time}`;
  const day = date.toLocaleDateString([], { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  return `${day} ${time}`;
};

export const ordinal = (n) => {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
};

// A waitlist entry's group ("Lab 02") and its full title ("CSEN 701 · Lab 02").
export const entryGroupName = (entry) => (entry.group ? groupLabel(entry.slotType, entry.group.groupNumber) : capitalize(entry.slotType));
export const entryTitle = (entry) => `${entry.course?.code ?? 'Course unavailable'} · ${entryGroupName(entry)}`;

// The students a Coordinator may move out of a group (advising students who don't need the course, as the
// server decided), those who can switch groups first.
export const movableStudents = (roster) => roster.students.filter((student) => student.option.kind !== 'none')
  .sort((a, b) => Number(a.option.kind === 'remove') - Number(b.option.kind === 'remove') || a.fullName.localeCompare(b.fullName));
