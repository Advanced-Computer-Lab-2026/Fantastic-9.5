import { Schedule } from '../models/Schedule.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { deriveStatus } from './scheduleWorkflow.service.js';

const REQUEST_LABELS = {
  slotChange: 'Slot change',
  mandatoryCourseRemoval: 'Mandatory course removal',
  extraHours: 'Extra hours',
  exitExam: 'Exit exam',
  graduationPlan: 'Graduation plan',
};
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
function awaitingAction({ slotChanges = [], removals = [], extraHours = [], exitExams = [], plans = [] }) {
  return [
    ...slotChanges.map((r) => ({ type: 'slotChange', submittedAt: r.createdAt })),
    ...removals.map((r) => ({ type: 'mandatoryCourseRemoval', submittedAt: r.createdAt })),
    ...extraHours.map((r) => ({ type: 'extraHours', submittedAt: r.createdAt })),
    ...exitExams.map((r) => ({ type: 'exitExam', submittedAt: r.createdAt })),
    ...plans.map((r) => ({ type: 'graduationPlan', submittedAt: r.submittedAt })),
  ].sort((a, b) => b.submittedAt - a.submittedAt)
    .map((item) => ({ ...item, label: REQUEST_LABELS[item.type] }));
}


// Load the current workflow facts once for a directory page or an individual student.
export async function loadStudentWorkflows(profiles, term) {
  if (!term || !profiles.length) return new Map();
  const userIds = profiles.map(profile => profile.user?._id ?? profile.user);
  const inTerm = { student: { $in: userIds }, term: term._id };

  const [schedules, swaps, slotChanges, removals, extraHours, exitExams, plans, activity] = await Promise.all([
    Schedule.find(inTerm).lean(),
    SwapRequest.find(inTerm).sort({ createdAt: -1 }).lean(),
    SlotChangeRequest.find({ ...inTerm, status: 'pending' }).lean(),
    MandatoryCourseRemovalRequest.find({ ...inTerm, decision: null }).lean(),
    ExtraHoursRequest.find({ ...inTerm, withdrawnAt: null, cancelledAt: null, revokedAt: null }).lean(),
    ExitExamRequest.find({ student: { $in: userIds }, decision: null }).lean(),
    GraduationPlan.find({ student: { $in: userIds }, submittedAt: { $ne: null }, decision: null }).select('student submittedAt').lean(),
    ScheduleActivity.find(inTerm).sort({ createdAt: -1 }).select('student action').lean(),
  ]);
  const latestAction = new Map();
  for (const entry of activity) if (!latestAction.has(String(entry.student))) latestAction.set(String(entry.student), entry.action);
  const scheduleOf = new Map(schedules.map((schedule) => [String(schedule.student), schedule]));
  const latestSwap = new Map();
  for (const swap of swaps) if (!latestSwap.has(String(swap.student))) latestSwap.set(String(swap.student), swap);
  const slotOf = byStudent(slotChanges);
  const removalOf = byStudent(removals);
  const extraOf = byStudent(extraHours);
  const exitOf = byStudent(exitExams);
  const planOf = byStudent(plans);

  return new Map(profiles.map(profile => {
    const key = String(profile.user?._id ?? profile.user);
    const extras = extraOf.get(key) ?? [];
    const pending = awaitingAction({
      slotChanges: slotOf.get(key), removals: removalOf.get(key), extraHours: extras.filter((r) => !r.decision),
      exitExams: exitOf.get(key), plans: planOf.get(key),
    });
    // The same settlement and reopening inputs as the student's advising details (#59), so both views agree.
    const approved = extras.filter((r) => r.decision === 'approved');
    const status = deriveStatus(profile, scheduleOf.get(key), {
      swap: latestSwap.get(key), pending,
      paymentChoice: approved.some((r) => !r.activatedAt),
      deferred: approved.some((r) => r.activatedAt && r.settlementOption === 'deferred'),
      settled: approved.some((r) => r.activatedAt),
      reopened: latestAction.get(key) === 'reopened',
    });
    return [key, { ...status, schedule: scheduleOf.get(key), pendingRequests: pending }];
  }));
}
