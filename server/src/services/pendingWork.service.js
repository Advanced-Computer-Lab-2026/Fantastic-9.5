// #122 the Coordinator's pending-work dashboard. Every status here is derived from completed actions
// (schedules, swap and request documents); nothing is stored or editable.
import { StudentProfile } from '../models/StudentProfile.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { loadStudentWorkflows } from './studentWorkflowRows.service.js';
import { PENDING_WORK_GROUPINGS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

const TYPE_LABELS = { normal: 'Normal students', advising: 'Advising students' };
const NO_REQUEST = 'none';
const NO_ADVISOR = 'unassigned';

function addTo(groups, key, label, row) {
  if (!groups.has(key)) groups.set(key, { key, label, students: [] });
  groups.get(key).students.push(row);
}

function group(rows, groupBy) {
  const groups = new Map();
  for (const row of rows) {
    if (groupBy === 'studentType') addTo(groups, row.studentType, TYPE_LABELS[row.studentType], row);
    else if (groupBy === 'advisor') {
      if (row.advisor) addTo(groups, row.advisor.id, row.advisor.fullName, row);
      else addTo(groups, NO_ADVISOR, 'No advisor assigned', row);
    } else if (row.pendingRequests.length === 0) addTo(groups, NO_REQUEST, 'No pending request', row);
    else for (const request of row.pendingRequests) addTo(groups, request.type, request.label, row);
  }
  const list = [...groups.values()].map((entry) => ({
    ...entry,
    count: entry.students.length,
    needingAction: entry.students.filter((s) => s.pendingRequests.length > 0).length,
  }));
  // Fixed "empty" buckets last, the rest alphabetical.
  const rank = (entry) => (entry.key === NO_REQUEST || entry.key === NO_ADVISOR ? 1 : 0);
  return list.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}

export async function getPendingWork({ groupBy = 'studentType' } = {}) {
  if (!PENDING_WORK_GROUPINGS.includes(groupBy)) throw new BadRequestError('That grouping is not supported.');
  const term = await findCurrentTerm();
  if (!term) return { term: null, groupBy, totals: { students: 0, withPendingRequests: 0 }, groups: [] };

  const profiles = await StudentProfile.find({ enrollmentStatus: 'active' })
    .populate('user', 'fullName email isActive').populate('currentAdvisor', 'fullName email').lean();
  const valid = profiles.filter((profile) => profile.user?.isActive);
  const workflows = await loadStudentWorkflows(valid, term);
  const rows = valid.map((profile) => {
    const key = String(profile.user._id);
    const { workflowStatus, blockingStep, pendingRequests } = workflows.get(key);
    return {
      userId: key,
      studentId: profile.studentId,
      fullName: profile.user.fullName,
      email: profile.user.email,
      studentType: profile.studentType,
      advisor: profile.currentAdvisor
        ? { id: String(profile.currentAdvisor._id), fullName: profile.currentAdvisor.fullName } : null,
      workflowStatus, blockingStep, pendingRequests,
    };
  }).sort((a, b) => a.studentId.localeCompare(b.studentId, undefined, { numeric: true }));

  return {
    term: { academicYear: term.academicYear, season: term.season },
    groupBy,
    totals: { students: rows.length, withPendingRequests: rows.filter((r) => r.pendingRequests.length > 0).length },
    groups: group(rows, groupBy),
  };
}
