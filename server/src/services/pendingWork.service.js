// #122 the Coordinator's pending-work dashboard. Every status here is derived from completed actions
// (schedules, swap and request documents); nothing is stored or editable.
import { StudentProfile } from '../models/StudentProfile.js';
import { Schedule } from '../models/Schedule.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { PENDING_WORK_GROUPINGS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

const TYPE_LABELS = { normal: 'Normal students', advising: 'Advising students' };
const REQUEST_LABELS = {
  slotChange: 'Slot change',
  mandatoryCourseRemoval: 'Mandatory course removal',
  extraHours: 'Extra hours',
};
const NO_REQUEST = 'none';
const NO_ADVISOR = 'unassigned';

const byStudent = (docs) => {
  const map = new Map();
  for (const doc of docs) {
    const key = String(doc.student);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(doc);
  }
  return map;
};

// Requests still waiting for staff action, newest first.
function awaitingAction({ slotChanges = [], removals = [], extraHours = [] }) {
  return [
    ...slotChanges.map((r) => ({ type: 'slotChange', submittedAt: r.createdAt })),
    ...removals.map((r) => ({ type: 'mandatoryCourseRemoval', submittedAt: r.createdAt })),
    ...extraHours.map((r) => ({ type: 'extraHours', submittedAt: r.createdAt })),
  ].sort((a, b) => b.submittedAt - a.submittedAt)
    .map((item) => ({ ...item, label: REQUEST_LABELS[item.type] }));
}

function deriveStatus(profile, schedule, { swap, pending, paymentChoice }) {
  const workflow = getWorkflow(profile, schedule);
  if (profile.studentType === 'normal') {
    if (swap?.status === 'open') return { workflowStatus: 'Swap Request Open', blockingStep: 'Matching swap partner' };
    if (swap?.status === 'completed') return { workflowStatus: 'Swap Completed', blockingStep: 'No blocking step' };
    return workflow;
  }
  const slot = pending.find((p) => p.type === 'slotChange');
  if (slot) return { workflowStatus: 'Change Request Pending', blockingStep: 'Slot-change decision' };
  const other = pending[0];
  if (other) return { workflowStatus: 'Pending Approval', blockingStep: `${other.label} decision` };
  if (paymentChoice) return { workflowStatus: 'Awaiting Payment Choice', blockingStep: 'Student payment choice' };
  return workflow;
}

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
  const userIds = valid.map((profile) => profile.user._id);
  const inTerm = { student: { $in: userIds }, term: term._id };

  const [schedules, swaps, slotChanges, removals, extraHours] = await Promise.all([
    Schedule.find(inTerm).lean(),
    SwapRequest.find(inTerm).sort({ createdAt: -1 }).lean(),
    SlotChangeRequest.find({ ...inTerm, status: 'pending' }).lean(),
    MandatoryCourseRemovalRequest.find({ ...inTerm, decision: null }).lean(),
    ExtraHoursRequest.find({ ...inTerm, withdrawnAt: null, cancelledAt: null }).lean(),
  ]);
  const scheduleOf = new Map(schedules.map((schedule) => [String(schedule.student), schedule]));
  const latestSwap = new Map();
  for (const swap of swaps) if (!latestSwap.has(String(swap.student))) latestSwap.set(String(swap.student), swap);
  const slotOf = byStudent(slotChanges);
  const removalOf = byStudent(removals);
  const extraOf = byStudent(extraHours);

  const rows = valid.map((profile) => {
    const key = String(profile.user._id);
    const extras = extraOf.get(key) ?? [];
    const pending = awaitingAction({
      slotChanges: slotOf.get(key), removals: removalOf.get(key), extraHours: extras.filter((r) => !r.decision),
    });
    const paymentChoice = extras.some((r) => r.decision === 'approved' && !r.settlementOption);
    const status = deriveStatus(profile, scheduleOf.get(key), { swap: latestSwap.get(key), pending, paymentChoice });
    return {
      userId: key,
      studentId: profile.studentId,
      fullName: profile.user.fullName,
      email: profile.user.email,
      studentType: profile.studentType,
      advisor: profile.currentAdvisor
        ? { id: String(profile.currentAdvisor._id), fullName: profile.currentAdvisor.fullName } : null,
      ...status,
      pendingRequests: pending,
    };
  }).sort((a, b) => a.studentId.localeCompare(b.studentId, undefined, { numeric: true }));

  return {
    term: { academicYear: term.academicYear, season: term.season },
    groupBy,
    totals: { students: rows.length, withPendingRequests: rows.filter((r) => r.pendingRequests.length > 0).length },
    groups: group(rows, groupBy),
  };
}
