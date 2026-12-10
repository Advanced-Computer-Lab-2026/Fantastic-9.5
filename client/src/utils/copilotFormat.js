// Display helpers shared by the Copilot panel (Advisor) and Copilot activity (Coordinator).
import { describePreference, formatMinute } from './preferenceFormat.js';
import { capitalize } from './scheduleFormat.js';

export const OPTION_TAG_LABELS = { bestMatch: 'Best match', mostHours: 'Most credit hours', mostCompact: 'Most compact' };
export const COURSE_ROLE_LABELS = { mandatory: 'Mandatory', locked: 'Extra hours', kept: 'Kept', optional: 'Added' };
export const OUTCOME_LABELS = { applied: 'Applied', notApplied: 'Not applied', noOptions: 'No valid option' };
export const OUTCOME_CHIPS = { applied: 'journey-chip-done', notApplied: 'journey-chip-neutral', noOptions: 'journey-chip-pending' };
const GROUP_PREFIX = { lecture: 'L', tutorial: 'T', lab: 'Lab ' };

// The same sentence advisors already see for preferences; note constraints have only the course code.
export function describeConstraint(constraint) {
  if (constraint.kind === 'preferredGroup') {
    return `Preferred group: ${constraint.course?.code || 'Course'}, group ${constraint.groupNumber}`;
  }
  return describePreference(constraint);
}

export function constraintSourceLabel(constraint) {
  return constraint.source === 'note' ? 'From note · AI' : `Preference ${constraint.priority + 1}`;
}

export const groupsLabel = (groups) => groups.map((group) => `${GROUP_PREFIX[group.type]}${group.groupNumber}`).join(' · ');

export function durationLabel(minutes) {
  if (!minutes) return 'None';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ');
}

export function dayRangeLabel(summary) {
  return summary.earliestStart === null ? '—' : `${formatMinute(summary.earliestStart)}–${formatMinute(summary.latestEnd)}`;
}

export function daysLabel(summary) {
  if (!summary.freeDays.length) return `${summary.daysOnCampus} (no day off)`;
  return `${summary.daysOnCampus} · ${summary.freeDays.map(capitalize).join(', ')} off`;
}

// Meetings for WeekCalendar from an option's courses.
export function optionCourses(option) {
  return option.courses.map((course) => ({ offering: course.offeringId, code: course.code, name: course.name, groups: course.groups }));
}

export function metShare(summary) {
  const total = summary.met.length + summary.missed.length;
  return total ? `${summary.met.length} of ${total}` : 'No preferences';
}
