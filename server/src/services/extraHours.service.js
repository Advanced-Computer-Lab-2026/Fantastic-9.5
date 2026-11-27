// Extra credit hours service (#83 request, #87 decision, #95 status & history).
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { Course } from '../models/Course.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { Schedule } from '../models/Schedule.js';
import { Notification } from '../models/Notification.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { notifyCoordinators } from './notification.service.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { allowanceFor } from './advisingSchedule.service.js';
import {
  EXTRA_HOUR_PRICES_PIASTRES,
  EXTRA_HOURS_MAX_TOTAL_HOURS,
  EXTRA_HOURS_MAX_ABOVE_ALLOWANCE,
  EXTRA_HOURS_UNDEFINED_ALLOWANCE_HOURS,
  EXTRA_HOURS_SETTLEMENT_STATUS,
  PROBATION_GPA_THRESHOLD,
  REQUEST_DECISIONS,
} from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

const withdrawableState = {
  decision: null, decidedAt: null, withdrawnAt: null, settlementOption: null,
  activatedAt: null, revokedAt: null, cancelledAt: null,
};

// Derive workflow status (#95)
export function deriveRequestStatus(request, payment = null, charge = null, reversal = null) {
  const status = EXTRA_HOURS_SETTLEMENT_STATUS;
  if (reversal) {
    return reversal.kind === 'refund' ? status.refunded : status.cancelled;
  }
  if (request.cancelledAt) return status.cancelled;
  if (request.withdrawnAt) return 'Withdrawn';
  if (request.decision === 'rejected') return 'Rejected';
  if (!request.decision) return 'Pending Coordinator Review';

  // Approved
  if (payment?.status === 'succeeded') return status.paid;
  if (charge?.status === 'outstanding') return status.deferred;
  // The latest gateway attempt ended without payment; the student can retry it (#93).
  if (payment?.status === 'failed') return status.failed;
  if (payment?.status === 'cancelled') return status.cancelled;
  return status.awaiting;
}

// Extra hours exist only for advising students (#83); any role allowed by the route may then act.
export async function assertStaffAccess(studentId) {
  const profile = await StudentProfile.findOne({ user: studentId }).select('studentType').lean();
  if (!profile) throw new NotFoundError('Student profile not found.');
  if (profile.studentType !== 'advising') {
    throw new BadRequestError('Extra hours are available only for advising students.');
  }
}

// Student eligibility & credit allowance snapshot (#83)
export async function getStudentEligibility(studentId, termId) {
  const profile = await StudentProfile.findOne({ user: studentId }).populate('user', 'fullName email isActive').lean();
  if (!profile || !profile.user) {
    throw new NotFoundError('Student profile not found.');
  }

  const isProbation = profile.academicStanding === 'probation'
    || (profile.gpa != null && profile.gpa >= PROBATION_GPA_THRESHOLD)
    || profile.advisingReason === 'probation';

  const { standardHours, allowedHours } = allowanceFor(profile);

  // In MET/DMET (10 semesters), semester 9 or 10 is graduating within one year (final year)
  const isGraduatingWithinYear = profile.currentSemester >= 9;

  // Find student's current schedule hours in this term
  const schedule = await Schedule.findOne({ student: studentId, term: termId }).populate({
    path: 'entries.offering',
    populate: { path: 'course', select: 'creditHours' },
  }).lean();

  const currentScheduleHours = (schedule?.entries ?? []).reduce(
    (sum, entry) => sum + (entry.offering?.course?.creditHours ?? 0),
    0
  );

  const baseAllowance = allowedHours ?? EXTRA_HOURS_UNDEFINED_ALLOWANCE_HOURS;
  const maxAllowedTotalHours = isGraduatingWithinYear
    ? EXTRA_HOURS_MAX_TOTAL_HOURS
    : Math.min(EXTRA_HOURS_MAX_TOTAL_HOURS, baseAllowance + EXTRA_HOURS_MAX_ABOVE_ALLOWANCE);

  const maxExtraHours = isProbation ? 0 : Math.max(0, maxAllowedTotalHours - currentScheduleHours);

  return {
    profile,
    isProbation,
    standardHours: baseAllowance,
    isGraduatingWithinYear,
    currentScheduleHours,
    maxAllowedTotalHours,
    maxExtraHours,
  };
}

export async function getOptionsForStaff(studentId, termId, actor) {
  await assertStaffAccess(studentId);
  const term = termId ? { _id: termId } : await findCurrentTerm();
  if (!term) throw new BadRequestError('Active academic term is required.');
  return getStudentEligibility(studentId, term._id);
}

export async function previewPricingForStaff(studentId, courseIds, actor) {
  await assertStaffAccess(studentId);
  if (!Array.isArray(courseIds) || !courseIds.length) throw new BadRequestError('Choose at least one course.');
  return calculateItemizedPricing(studentId, courseIds);
}

// Hour limits (#83): the schedule after the request may not exceed the university maximum, nor
// (unless the student graduates within a year) the standard allowance plus the permitted extra.
function assertWithinHourLimits(eligibility, totalHours) {
  const resultingTotal = eligibility.currentScheduleHours + totalHours;
  if (resultingTotal > EXTRA_HOURS_MAX_TOTAL_HOURS) {
    throw new BadRequestError(
      `Total hours (${resultingTotal}) would exceed the absolute university maximum of ${EXTRA_HOURS_MAX_TOTAL_HOURS} hours.`
    );
  }
  if (!eligibility.isGraduatingWithinYear && resultingTotal > eligibility.maxAllowedTotalHours) {
    throw new BadRequestError(
      `A student not graduating within one year may add at most ${EXTRA_HOURS_MAX_ABOVE_ALLOWANCE} hours above the standard allowance (${eligibility.maxAllowedTotalHours} hours in total).`
    );
  }
}

// The requested courses must be real offerings the student can still take this term.
async function assertCoursesRequestable(studentId, term, courseIds, profile) {
  const offerings = await CourseOffering.find({
    term: term._id, isPublished: true, course: { $in: courseIds },
    eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } },
  }).populate('course', 'code offeringSeasons').lean();
  const offered = new Map(offerings.filter((item) => item.course?.offeringSeasons.includes(term.season))
    .map((item) => [String(item.course._id), item.course.code]));
  const missing = courseIds.filter((id) => !offered.has(String(id)));
  if (missing.length) {
    throw new BadRequestError('Every requested course needs a published offering for this term that suits the student. Reload the course list.');
  }
  const [records, schedule] = await Promise.all([
    CourseRecord.find({ student: studentId, course: { $in: courseIds }, status: { $in: ['passed', 'current'] } }).select('course').lean(),
    Schedule.findOne({ student: studentId, term: term._id }).populate('entries.offering', 'course').lean(),
  ]);
  const scheduled = new Set((schedule?.entries ?? []).map((entry) => String(entry.offering?.course)));
  const blocked = [...new Set([...records.map((record) => String(record.course)), ...courseIds.filter((id) => scheduled.has(String(id)))])];
  if (blocked.length) {
    throw new ConflictError(`${blocked.map((id) => offered.get(id) ?? 'A course').join(', ')} is already passed, in progress or in the draft schedule.`);
  }
}

// Price calculation for candidate courses (#83)
export async function calculateItemizedPricing(studentId, courseIds) {
  const courses = await Course.find({ _id: { $in: courseIds } }).lean();
  if (courses.length !== courseIds.length) {
    throw new BadRequestError('One or more selected courses do not exist in the catalogue.');
  }

  // Check previous attempts on CourseRecord to distinguish repeated vs new courses
  const pastRecords = await CourseRecord.find({
    student: studentId,
    course: { $in: courseIds },
  }).select('course status').lean();

  const attemptedCourseIds = new Set(pastRecords.map((r) => String(r.course)));

  const items = courses.map((course) => {
    const isRepeated = attemptedCourseIds.has(String(course._id));
    const kind = isRepeated ? 'repeated' : 'new';
    const unitPrice = isRepeated
      ? EXTRA_HOUR_PRICES_PIASTRES.repeated
      : EXTRA_HOUR_PRICES_PIASTRES.new;
    const hours = course.creditHours;
    const subtotal = hours * unitPrice;

    return {
      course: course._id,
      code: course.code,
      name: course.name,
      hours,
      kind,
      unitPrice,
      subtotal,
    };
  });

  const totalHours = items.reduce((sum, item) => sum + item.hours, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);

  return { items, totalHours, totalAmount };
}

// #83 Request extra credit hours
export async function requestExtraHours(studentId, { termId, courseIds }, actor) {
  if (!actor || !['advisor', 'coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Only an Advisor or Coordinator can request extra credit hours.');
  }

  if (!courseIds || !Array.isArray(courseIds) || courseIds.length === 0) {
    throw new BadRequestError('At least one course must be specified for extra hours.');
  }

  // Remove duplicates
  const uniqueCourseIds = [...new Set(courseIds.map(String))];
  if (uniqueCourseIds.length !== courseIds.length) {
    throw new BadRequestError('A course can appear only once in a request.');
  }

  await assertStaffAccess(studentId);
  const term = termId ? await AcademicTerm.findById(termId).select('season').lean() : await findCurrentTerm();
  if (!term) throw new BadRequestError('Active academic term is required.');

  const eligibility = await getStudentEligibility(studentId, term._id);

  if (eligibility.isProbation) {
    throw new BadRequestError('Probation students cannot receive extra credit hours.');
  }

  // Check existing open request
  const existingOpen = await ExtraHoursRequest.findOne({
    student: studentId,
    term: term._id,
    decision: null,
    withdrawnAt: null,
  }).lean();

  if (existingOpen) {
    throw new ConflictError('An open extra-hours request already exists for this student in this term.');
  }

  await assertCoursesRequestable(studentId, term, uniqueCourseIds, eligibility.profile);
  const { items, totalHours, totalAmount } = await calculateItemizedPricing(studentId, uniqueCourseIds);
  assertWithinHourLimits(eligibility, totalHours);

  const request = await ExtraHoursRequest.create({
    student: studentId,
    term: term._id,
    requestedBy: actor.id,
    items: items.map(({ course, hours, kind, unitPrice, subtotal }) => ({
      course,
      hours,
      kind,
      unitPrice,
      subtotal,
    })),
    totalHours,
    totalAmount,
    eligibility: {
      allowanceHours: eligibility.standardHours,
      graduatingWithinYear: eligibility.isGraduatingWithinYear,
    },
  });

  // #120 the Coordinator decides next.
  await notifyCoordinators({
    title: 'Extra-hours request needs review',
    message: `${actor.fullName} requested ${request.totalHours} extra credit hours for a student.`,
    related: { kind: 'extraHoursRequest', item: request._id },
    dedupeKey: `extraHoursRequest:${request._id}`,
  });

  return request;
}

// #87 Coordinator approve or reject an extra-hours request
export async function decideExtraHoursRequest(requestId, { decision, decisionNote }, actor) {
  if (!actor || !['coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Only a Coordinator or Administrator can decide an extra-hours request.');
  }

  if (!decision || !REQUEST_DECISIONS.includes(decision)) {
    throw new BadRequestError('Decision must be either "approved" or "rejected".');
  }

  if (!decisionNote || !decisionNote.trim()) {
    throw new BadRequestError('A response note is required with the decision (#87).');
  }

  const request = await ExtraHoursRequest.findById(requestId).lean();
  if (!request) throw new NotFoundError('Extra-hours request not found.');

  if (request.withdrawnAt) {
    throw new ConflictError('A withdrawn request cannot be decided.');
  }

  if (request.decision) {
    throw new ConflictError('This extra-hours request has already been decided.');
  }

  const changes = {
    decision,
    decisionNote: decisionNote.trim(),
    decidedBy: actor.id,
    decidedAt: new Date(),
  };

  if (decision === 'approved') {
    // Approval confirms the eligibility rules and the itemized cost as they stand now (#87).
    const eligibility = await getStudentEligibility(request.student, request.term);
    if (eligibility.isProbation) {
      throw new ConflictError('This student is on probation and cannot receive extra hours. Reject the request.');
    }
    const priced = await calculateItemizedPricing(request.student, request.items.map((item) => item.course));
    assertWithinHourLimits(eligibility, priced.totalHours);
    changes.items = priced.items.map(({ course, hours, kind, unitPrice, subtotal }) => ({ course, hours, kind, unitPrice, subtotal }));
    changes.totalHours = priced.totalHours;
    changes.totalAmount = priced.totalAmount;
  }

  // A concurrent decision or Advisor withdrawal can win this race.
  const decided = await ExtraHoursRequest.findOneAndUpdate(
    { _id: requestId, decision: null, withdrawnAt: null },
    { $set: changes },
    { new: true, runValidators: true },
  );
  if (!decided) throw new ConflictError('This extra-hours request is no longer pending. Reload the request.');

  // The requesting Advisor is told here. The student's notice comes from the student-event worker (#117),
  // so sending one here as well would show it twice.
  await Notification.create({
    recipient: decided.requestedBy,
    title: `Extra hours request ${decision}`,
    message: `The extra-hours request for ${decided.totalHours} hours was ${decision}. Note: ${decided.decisionNote}`,
    related: { kind: 'extraHoursRequest', item: decided._id },
  });

  return decided;
}

// #96 Keep the original request and close it only while it is awaiting review.
export async function withdrawExtraHoursRequest(requestId, actor) {
  if (actor?.role !== 'advisor') throw new ForbiddenError('Only the requesting Advisor can withdraw extra hours.');
  const owner = { _id: requestId, requestedBy: actor.id };
  const request = await ExtraHoursRequest.findOneAndUpdate(
    { ...owner, ...withdrawableState },
    { $set: { withdrawnAt: new Date() }, $inc: { __v: 1 } },
    { new: true, runValidators: true },
  ).select('withdrawnAt').lean();
  if (request) return { id: String(request._id), withdrawnAt: request.withdrawnAt };

  if (!await ExtraHoursRequest.exists(owner)) throw new NotFoundError('Extra-hours request not found.');
  throw new ConflictError('Only a pending extra-hours request can be withdrawn. Reload the request for its current status.');
}

// #95 View status and history of extra-hours requests for a student
export async function getExtraHoursRequests(studentId, actor) {
  // Access control
  if (actor.role === 'student' && String(actor.id) !== String(studentId)) {
    throw new ForbiddenError('Students may view only their own extra-hours requests.');
  }
  if (actor.role === 'advisor') await assertStaffAccess(studentId);

  const requests = await ExtraHoursRequest.find({ student: studentId })
    .populate('term', 'academicYear season')
    .populate('requestedBy', 'fullName email')
    .populate('decidedBy', 'fullName email')
    .populate('cancelledBy', 'fullName email')
    .populate('items.course', 'code name creditHours')
    .sort({ createdAt: -1 })
    .lean();

  const history = await presentExtraHoursRequests(requests);
  return history.map(({ requestedBy, ...item }, index) => {
    const request = requests[index];
    return { ...item, canWithdraw: actor.role === 'advisor' && String(actor.id) === String(requestedBy?._id ?? requestedBy)
      && Object.keys(withdrawableState).every((field) => request[field] == null) };
  });
}

// A successful payment wins over any other attempt; otherwise use the newest attempt.
export async function loadExtraHoursSettlementRecords(requestIds) {
  const [payments, charges, reversals] = await Promise.all([
    ExtraHoursPayment.find({ request: { $in: requestIds } }).sort({ attempt: -1 }).lean(),
    DeferredCharge.find({ request: { $in: requestIds } }).lean(),
    ExtraHoursReversal.find({ request: { $in: requestIds } }).populate('performedBy', 'fullName').lean(),
  ]);

  const paymentByReq = new Map();
  for (const p of payments) {
    if (!paymentByReq.has(String(p.request)) || p.status === 'succeeded') {
      paymentByReq.set(String(p.request), p);
    }
  }

  const chargeByReq = new Map(charges.map((c) => [String(c.request), c]));
  const reversalByReq = new Map(reversals.map((r) => [String(r.request), r]));
  return { paymentByReq, chargeByReq, reversalByReq };
}

// Both the student history and Coordinator search show the same settlement status.
export async function presentExtraHoursRequests(requests, records) {
  if (!requests.length) return [];
  const { paymentByReq, chargeByReq, reversalByReq } = records
    ?? await loadExtraHoursSettlementRecords(requests.map(({ _id }) => _id));

  return requests.map((req) => {
    const id = String(req._id);
    const payment = paymentByReq.get(id);
    const charge = chargeByReq.get(id);
    const reversal = reversalByReq.get(id);
    const derivedStatus = deriveRequestStatus(req, payment, charge, reversal);

    return {
      id,
      student: req.student,
      requestedBy: req.requestedBy,
      term: req.term,
      totalHours: req.totalHours,
      totalAmount: req.totalAmount,
      totalAmountEgp: req.totalAmount / 100,
      decision: req.decision,
      decisionNote: req.decisionNote,
      eligibility: req.eligibility,
      decidedBy: req.decidedBy,
      decidedAt: req.decidedAt,
      settlementOption: req.settlementOption,
      derivedStatus,
      withdrawnAt: req.withdrawnAt,
      activatedAt: req.activatedAt,
      cancelledAt: req.cancelledAt,
      cancelReason: req.cancelReason,
      createdAt: req.createdAt,
      items: (req.items ?? []).map((item) => ({
        courseId: item.course?._id ?? item.course,
        code: item.course?.code ?? 'N/A',
        name: item.course?.name ?? 'Course',
        hours: item.hours,
        kind: item.kind,
        unitPrice: item.unitPrice,
        unitPriceEgp: item.unitPrice / 100,
        subtotal: item.subtotal,
        subtotalEgp: item.subtotal / 100,
      })),
      payment: payment ? {
        attempt: payment.attempt,
        method: payment.method,
        status: payment.status,
        reference: payment.reference,
        completedAt: payment.completedAt,
      } : null,
      deferredCharge: charge ? {
        installment: charge.installment,
        reference: charge.reference,
        status: charge.status,
        confirmedAt: charge.confirmedAt,
      } : null,
      reversal: reversal ? {
        kind: reversal.kind,
        amount: reversal.amount,
        amountEgp: reversal.amount / 100,
        performedBy: reversal.performedBy?.fullName ?? 'Staff',
        reason: reversal.reason,
        createdAt: reversal.createdAt,
      } : null,
    };
  });
}

// Cancel an approved request (precondition for refund / deferred cancellation in #102)
export async function cancelApprovedRequest(requestId, reason, actor) {
  if (!actor || !['coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Only a Coordinator or Administrator can cancel an extra-hours request.');
  }

  const request = await ExtraHoursRequest.findById(requestId);
  if (!request) throw new NotFoundError('Extra-hours request not found.');

  if (request.decision !== 'approved') {
    throw new BadRequestError('Only an approved request can be cancelled.');
  }

  if (request.cancelledAt) {
    throw new ConflictError('This request has already been cancelled.');
  }

  request.cancelledAt = new Date();
  request.cancelledBy = actor.id;
  request.cancelReason = (reason ?? 'Cancelled by staff').trim();
  await request.save();

  // #120 a paid or deferred charge on a cancelled request still has to be refunded or cancelled.
  const [paid, deferred] = await Promise.all([
    ExtraHoursPayment.exists({ request: request._id, status: 'succeeded' }),
    DeferredCharge.exists({ request: request._id, status: 'outstanding' }),
  ]);
  if (paid || deferred) {
    await notifyCoordinators({
      title: 'Extra-hours reversal needs action',
      message: paid ? 'A cancelled extra-hours request has a paid charge that needs a refund.'
        : 'A cancelled extra-hours request has a deferred charge that needs to be cancelled.',
      related: { kind: 'extraHoursRequest', item: request._id },
      dedupeKey: `extraHoursReversal:${request._id}`,
    });
  }

  return request;
}
