// #79 Validation issues of an advising draft schedule before it is processed.
// Covers missing mandatory courses, missing required slots, prerequisites, unpublished
// offerings, timetable clashes, capacity and allowed or approved credit hours.
// `collectValidationIssues` is exported so marking ready (#80) and processing (#81) can reuse it.
import { CourseOffering } from '../models/CourseOffering.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { ConflictError } from '../utils/errors.js';
import { requiredSlotTypes } from '../utils/scheduleEntries.js';
import { assignedMeetings, sessionsOverlap } from '../utils/timetable.js';
import { allowanceFor, getContext, mandatoryIds } from './advisingSchedule.service.js';
import { projectEligibility, validateProjectCourses } from './bachelorProject.service.js';

const blocking = (type, message, course = null) => ({ type, severity: 'blocking', message, course });
const warning = (type, message, course = null) => ({ type, severity: 'warning', message, course });

function entryIssues(entry, offering, term, passed) {
  if (!offering?.course) {
    return [blocking('unpublishedOffering', 'A course in this draft no longer has a course offering. Remove it from the draft.')];
  }
  const { code } = offering.course;
  const issues = [];
  if (!offering.isPublished || String(offering.term) !== String(term._id)) {
    issues.push(blocking('unpublishedOffering', `${code} is not published for this term.`, code));
  }
  const missingPrerequisites = (offering.course.prerequisites ?? []).filter((item) => !passed.has(String(item._id ?? item)));
  if (missingPrerequisites.length) {
    const names = missingPrerequisites.map((item) => item.code ?? 'a prerequisite').join(', ');
    issues.push(blocking('prerequisite', `${code} needs ${names} to be passed first.`, code));
  }
  const required = requiredSlotTypes(offering);
  if (!required.length) issues.push(blocking('missingSlot', `${code} has no schedulable groups. Ask an Administrator to complete its offering.`, code));
  for (const type of SLOT_TYPES) {
    const slotId = entry[`${type}Slot`];
    const slot = slotId && offering.slots.find((item) => String(item._id) === String(slotId) && item.type === type);
    if (!required.includes(type)) {
      if (slotId) issues.push(blocking('missingSlot', `${code} does not require the assigned ${type} group. Remove it.`, code));
      continue;
    }
    if (!slotId) issues.push(blocking('missingSlot', `${code} has no ${type} group assigned.`, code));
    else if (!slot?.sessions?.length) issues.push(blocking('missingSlot', `The assigned ${code} ${type} group is unavailable or has no sessions. Choose another group.`, code));
    else if (slot.assignedCount > slot.capacity) {
      issues.push(blocking('capacity', `${code} ${type} group ${slot.groupNumber} is over capacity (${slot.assignedCount}/${slot.capacity}).`, code));
    }
  }
  return issues;
}

function clashIssues(entries, offeringById) {
  const meetings = assignedMeetings(entries, offeringById);
  const seen = new Set();
  const issues = [];
  meetings.forEach((a, index) => {
    for (const b of meetings.slice(index + 1)) {
      const pair = [a.label, b.label].sort().join(' / ');
      if (a.slotId === b.slotId || seen.has(pair) || !sessionsOverlap(a, b)) continue;
      seen.add(pair);
      issues.push(blocking('clash', `${a.label} overlaps ${b.label} on ${a.day[0].toUpperCase()}${a.day.slice(1)}.`));
    }
  });
  return issues;
}

export async function collectValidationIssues(profile, term, schedule, session = null) {
  const entries = schedule.entries ?? [];
  const withSession = (query) => (session ? query.session(session) : query);
  const [offerings, records, mandatory, extraRequests] = await Promise.all([
    withSession(CourseOffering.find({ _id: { $in: entries.map((entry) => entry.offering) } })
      .populate({ path: 'course', select: 'code name creditHours lectureHours tutorialHours labHours prerequisites',
        populate: { path: 'prerequisites', select: 'code' } })).lean(),
    withSession(CourseRecord.find({ student: profile.user, status: 'passed' }).select('course')).lean(),
    mandatoryIds(profile.user, term._id, session),
    withSession(ExtraHoursRequest.find({ student: profile.user, term: term._id, decision: 'approved',
      activatedAt: { $ne: null }, revokedAt: null, cancelledAt: null }).select('totalHours items')).lean(),
  ]);
  const offeringById = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const passed = new Set(records.map((record) => String(record.course)));
  const issues = [];
  if (!entries.length && !schedule.bachelorProject) issues.push(blocking('emptyDraft', 'The draft has no courses yet.'));
  if (schedule.bachelorProject) {
    const eligibility = await projectEligibility(profile, session);
    if (!eligibility.eligible) {
      issues.push(blocking('bachelorProject', `Bachelor-project eligibility is no longer met: ${eligibility.reasons.join(' ')}`));
    }
    try {
      // Validation is read-only. Approval provenance is assigned only by draft writes.
      await validateProjectCourses(entries.map(entry => ({ ...entry })), profile, term._id, session);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      issues.push(blocking('bachelorProject', error.message));
    }
  }

  // Missing mandatory courses: blocking when offered for this student this term, otherwise informational.
  const scheduledCourses = new Set(offerings.map((offering) => String(offering.course?._id)));
  const missing = [...mandatory].filter((id) => !scheduledCourses.has(id));
  if (missing.length) {
    const offered = await withSession(CourseOffering.find({ term: term._id, isPublished: true, course: { $in: missing },
      eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } } })
      .populate('course', 'code')).lean();
    const offeredIds = new Set(offered.map((offering) => String(offering.course?._id)));
    for (const offering of offered) {
      issues.push(blocking('missingMandatory', `Mandatory course ${offering.course.code} is not in the draft.`, offering.course.code));
    }
    const notOffered = missing.length - offeredIds.size;
    if (notOffered > 0) {
      issues.push(warning('missingMandatory', `${notOffered} mandatory course${notOffered === 1 ? ' has' : 's have'} no published offering this term and cannot be scheduled yet.`));
    }
  }

  for (const entry of entries) {
    const offering = offeringById.get(String(entry.offering));
    issues.push(...entryIssues(entry, offering, term, passed));
    if (entry.extraHoursRequest && !extraRequests.some((request) => String(request._id) === String(entry.extraHoursRequest)
      && request.items?.some((item) => String(item.course) === String(offering?.course?._id)))) {
      issues.push(blocking('creditHours', `${offering?.course?.code ?? 'A scheduled course'} needs active, settled extra-hours approval.`));
    }
  }
  issues.push(...clashIssues(entries, offeringById));

  const selectedHours = offerings.reduce((sum, offering) => sum + (offering.course?.creditHours ?? 0), 0);
  const extraHours = extraRequests.reduce((sum, request) => sum + request.totalHours, 0);
  const { allowedHours } = allowanceFor(profile);
  if (allowedHours === null) {
    issues.push(warning('creditHours', `No standard credit-hour allowance is defined for semester ${profile.currentSemester}. Check the hours manually.`));
  } else if (selectedHours > allowedHours + extraHours) {
    issues.push(blocking('creditHours', `The draft has ${selectedHours} credit hours but only ${allowedHours + extraHours} are allowed`
      + `${extraHours ? ` (${allowedHours} standard + ${extraHours} approved extra)` : ''}. Remove courses or request extra hours.`));
  }
  return issues;
}

export async function getValidationIssues(studentId, actor) {
  const { profile, term, schedule } = await getContext(studentId, actor);
  if (!schedule) throw new ConflictError('Create a draft schedule before checking it for issues.');
  const issues = await collectValidationIssues(profile, term, schedule);
  const processingBlockers = await collectProcessingBlockers(profile.user, term._id);
  return {
    scheduleVersion: schedule.__v ?? 0,
    checkedAt: new Date(),
    blockingCount: issues.filter((issue) => issue.severity === 'blocking').length,
    warningCount: issues.filter((issue) => issue.severity === 'warning').length,
    issues,
    processingBlockers,
  };
}

// #81: review can proceed while a decision is pending, but final processing cannot.
export async function collectProcessingBlockers(studentId, termId, session = null) {
  const scope = { student: studentId, term: termId };
  const pendingSlot = await SlotChangeRequest.exists({ ...scope, status: 'pending' }).session(session);
  const pendingRemoval = await MandatoryCourseRemovalRequest.exists({ ...scope, decision: null }).session(session);
  const extras = await ExtraHoursRequest.find({ ...scope, withdrawnAt: null, cancelledAt: null, revokedAt: null,
    decision: { $in: [null, 'approved'] } }).select('decision settlementOption activatedAt').session(session).lean();
  const issues = [];
  if (pendingSlot) issues.push(blocking('slotChange', 'Resolve all Pending slot-change requests before processing.'));
  if (pendingRemoval) issues.push(blocking('approval', 'A mandatory-course removal request still needs a Coordinator decision.'));
  if (extras.some((request) => !request.decision)) {
    issues.push(blocking('approval', 'An extra-hours request still needs a Coordinator decision.'));
  }
  if (extras.some((request) => request.decision === 'approved' && !request.settlementOption)) {
    issues.push(blocking('paymentChoice', 'The student must choose how to settle the approved extra hours.'));
  }
  if (extras.some((request) => request.decision === 'approved' && request.settlementOption && !request.activatedAt)) {
    issues.push(blocking('settlement', 'Complete payment or confirm deferral of the approved extra hours before processing.'));
  }
  return issues;
}
