// Pure helpers for the Coordinator's Pending work page (#122): filtering, de-duplicated counts and labels.
import { capitalize } from './scheduleFormat.js';

export const SUMMARY_ALL = 'all';
export const SUMMARY_PENDING = 'pending';

// Shown first in the workflow filters even when no student currently has them.
const LEADING_STATUSES = ['Draft', 'Ready for Student Review', 'Processed'];

// Visual treatment per workflow status; anything else keeps its label on a neutral chip.
const STATUS_TONES = {
  'Ready for Student Review': 'accent', 'Ready to Process': 'accent', Reopened: 'accent',
  'Pending Approval': 'pending', 'Change Request Pending': 'pending',
  'Schedule Assigned': 'done', Processed: 'done', 'Swap Completed': 'done',
};
export const statusTone = (status) => STATUS_TONES[status] ?? 'neutral';

export const termLabel = (term) => `${capitalize(term.season)} ${term.academicYear}`;

const inSummary = (student, summary) => summary === SUMMARY_ALL || student.pendingRequests.length > 0;
export const matchesFilters = (student, { summary, status }) => inSummary(student, summary) && (!status || student.workflowStatus === status);

// Request-type grouping can list a student in several groups, so counts go by userId.
export function uniqueStudents(groups) {
  const students = new Map();
  for (const group of groups) for (const student of group.students) students.set(student.userId, student);
  return [...students.values()];
}

// Workflow filter options with their student counts for the selected summary card.
export function statusOptions(students, summary) {
  const counts = new Map();
  for (const student of students) {
    if (inSummary(student, summary)) counts.set(student.workflowStatus, (counts.get(student.workflowStatus) ?? 0) + 1);
  }
  const present = [...new Set(students.map((student) => student.workflowStatus))]
    .filter((status) => !LEADING_STATUSES.includes(status)).sort((a, b) => a.localeCompare(b));
  return [...LEADING_STATUSES, ...present].map((status) => ({ status, count: counts.get(status) ?? 0 }));
}

// Each group with only the rows that pass the filters; its header counts come from those rows.
export function filterGroups(groups, filters) {
  return groups.map((group) => {
    const students = group.students.filter((student) => matchesFilters(student, filters));
    return { ...group, students, count: students.length, needingAction: students.filter((student) => student.pendingRequests.length > 0).length };
  }).filter((group) => group.students.length > 0);
}

// "Extra hours ×2, Graduation plan" for one student's requests awaiting staff action.
export function pendingRequestsText(requests) {
  const counts = new Map();
  for (const request of requests) counts.set(request.label, (counts.get(request.label) ?? 0) + 1);
  return [...counts].map(([label, count]) => (count > 1 ? `${label} ×${count}` : label)).join(', ');
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
