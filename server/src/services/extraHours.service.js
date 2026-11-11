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
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { allowanceFor } from './advisingSchedule.service.js';
import {
  EXTRA_HOUR_PRICES_PIASTRES,
  EXTRA_HOURS_MAX_TOTAL_HOURS,
  EXTRA_HOURS_MAX_ABOVE_ALLOWANCE,
  PROBATION_GPA_THRESHOLD,
  REQUEST_DECISIONS,
} from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

// Derive workflow status (#95)
export function deriveRequestStatus(request, payment = null, charge = null, reversal = null) {
  if (reversal) {
    return reversal.kind === 'refund' ? 'Refunded' : 'Cancelled';
  }
  if (request.cancelledAt) return 'Cancelled';
  if (request.withdrawnAt) return 'Withdrawn';
  if (request.decision === 'rejected') return 'Rejected';
  if (!request.decision) return 'Pending Coordinator Review';

  // Approved
  if (payment?.status === 'succeeded') return 'Paid';
  if (charge?.status === 'outstanding') return 'Deferred to Next Installment';
  return 'Awaiting Payment Choice';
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

  const baseAllowance = allowedHours ?? 18;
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

  const term = termId ? { _id: termId } : await findCurrentTerm();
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

  const { items, totalHours, totalAmount } = await calculateItemizedPricing(studentId, uniqueCourseIds);

  // Check hour limits
  const resultingTotal = eligibility.currentScheduleHours + totalHours;
  if (resultingTotal > EXTRA_HOURS_MAX_TOTAL_HOURS) {
    throw new BadRequestError(
      `Total hours (${resultingTotal}) would exceed the absolute university maximum of ${EXTRA_HOURS_MAX_TOTAL_HOURS} hours.`
    );
  }

  if (!eligibility.isGraduatingWithinYear && totalHours > EXTRA_HOURS_MAX_ABOVE_ALLOWANCE) {
    throw new BadRequestError(
      `A student not graduating within one year may add at most ${EXTRA_HOURS_MAX_ABOVE_ALLOWANCE} hours above the standard allowance.`
    );
  }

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

  const request = await ExtraHoursRequest.findById(requestId);
  if (!request) throw new NotFoundError('Extra-hours request not found.');

  if (request.withdrawnAt) {
    throw new ConflictError('A withdrawn request cannot be decided.');
  }

  if (request.decision) {
    throw new ConflictError('This extra-hours request has already been decided.');
  }

  request.decision = decision;
  request.decisionNote = decisionNote.trim();
  request.decidedBy = actor.id;
  request.decidedAt = new Date();

  await request.save();

  // Notify the requesting advisor and student
  await Notification.create([
    {
      recipient: request.requestedBy,
      title: `Extra hours request ${decision}`,
      message: `The extra-hours request for ${request.totalHours} hours was ${decision}. Note: ${request.decisionNote}`,
      related: { kind: 'extraHoursRequest', item: request._id },
    },
    {
      recipient: request.student,
      title: `Extra hours request ${decision}`,
      message: `Your extra-hours request for ${request.totalHours} hours was ${decision} by the Coordinator.`,
      related: { kind: 'extraHoursRequest', item: request._id },
    },
  ]);

  return request;
}

// #95 View status and history of extra-hours requests for a student
export async function getExtraHoursRequests(studentId, actor) {
  // Access control
  if (actor.role === 'student' && String(actor.id) !== String(studentId)) {
    throw new ForbiddenError('Students may view only their own extra-hours requests.');
  }

  const requests = await ExtraHoursRequest.find({ student: studentId })
    .populate('term', 'academicYear season')
    .populate('requestedBy', 'fullName email')
    .populate('decidedBy', 'fullName email')
    .populate('cancelledBy', 'fullName email')
    .populate('items.course', 'code name creditHours')
    .sort({ createdAt: -1 })
    .lean();

  if (!requests.length) return [];

  const requestIds = requests.map((r) => r._id);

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

  return requests.map((req) => {
    const id = String(req._id);
    const payment = paymentByReq.get(id);
    const charge = chargeByReq.get(id);
    const reversal = reversalByReq.get(id);
    const derivedStatus = deriveRequestStatus(req, payment, charge, reversal);

    return {
      id,
      student: req.student,
      term: req.term,
      totalHours: req.totalHours,
      totalAmount: req.totalAmount,
      totalAmountEgp: req.totalAmount / 100,
      decision: req.decision,
      decisionNote: req.decisionNote,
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

  return request;
}
