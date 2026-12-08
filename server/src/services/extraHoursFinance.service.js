// Financial records, reversals (#102), CSV export (#127) and the record details (#101)
// for extra hours.
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { syncSeats } from './seatReservation.service.js';
import { announceFreedSeats } from '../utils/seatEvents.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { neutraliseFormula } from '../utils/csv.js';
import { FINANCIAL_RECORD_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

// One guard for every staff-only finance entry point (#98-#102, #127). The role
// comes from the session, never from the request.
function assertFinanceAccess(actor, message = 'Only a Coordinator or Administrator can access extra-hours financial records.') {
  if (!actor || !['coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError(message);
  }
}

// A reversal points at the record it reversed, so one map serves both record types.
export function reversalKey(reversal) {
  return String(reversal.payment ?? reversal.deferredCharge);
}

// The status shown to staff: the stored status with an append-only reversal applied
// on top. The list and the record details must derive it the same way (#101).
export function deriveFinancialStatus(recordType, record, reversal) {
  if (recordType === 'payment') return reversal ? 'refunded' : record.status;
  return reversal || record.status === 'cancelled' ? 'cancelled' : record.status;
}

// Staff identity for the details: never anything but the public profile fields.
function staffView(user) {
  if (!user) return null;
  return { id: String(user._id), fullName: user.fullName, email: user.email, role: user.role ?? null };
}

// List extra-hours financial records with search and filter (#98-#101)
export async function listFinancialRecords(filters = {}, actor) {
  assertFinanceAccess(actor);

  const { search, fromDate, toDate, settlementOption, status } = filters;

  // Find payments and deferred charges
  const paymentQuery = {};
  const chargeQuery = {};

  if (settlementOption && !['wallet', 'gateway', 'deferred'].includes(settlementOption)) {
    throw new BadRequestError('Choose a valid settlement option.');
  }
  // A payment's settlement option is its method, so wallet and gateway must each
  // narrow the payments to that method, not just leave the deferred charges out.
  if (settlementOption === 'wallet' || settlementOption === 'gateway') {
    paymentQuery.method = settlementOption;
  }

  if (fromDate || toDate) {
    const dateFilter = {};
    const start = fromDate ? startOfCampusDay(fromDate) : null;
    const end = toDate ? startOfCampusDay(toDate, 1) : null;
    if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) {
      throw new BadRequestError('The date range is not valid.');
    }
    if (start && end && start >= end) throw new BadRequestError('The start date must not be after the end date.');
    if (start) dateFilter.$gte = start;
    if (end) dateFilter.$lt = end;
    paymentQuery.createdAt = dateFilter;
    chargeQuery.createdAt = dateFilter;
  }

  const [payments, charges, reversals] = await Promise.all([
    settlementOption === 'deferred' ? [] : ExtraHoursPayment.find(paymentQuery)
      .populate('request')
      .populate('student', 'fullName email')
      .sort({ createdAt: -1 })
      .lean(),
    settlementOption && settlementOption !== 'deferred' ? [] : DeferredCharge.find(chargeQuery)
      .populate('request')
      .populate('student', 'fullName email')
      .sort({ createdAt: -1 })
      .lean(),
    ExtraHoursReversal.find().populate('performedBy', 'fullName email').lean(),
  ]);

  const reversalByRecord = new Map(reversals.map((reversal) => [reversalKey(reversal), reversal]));

  // Student profiles for studentId lookup
  const studentIds = [
    ...new Set([
      ...payments.map((p) => p.student?._id ?? p.student),
      ...charges.map((c) => c.student?._id ?? c.student),
    ]),
  ];
  const profiles = await StudentProfile.find({ user: { $in: studentIds } }).select('user studentId major').lean();
  const profileByUser = new Map(profiles.map((p) => [String(p.user), p]));

  // Shape rows
  const rows = [];

  for (const p of payments) {
    const reversal = reversalByRecord.get(String(p._id));
    const derivedStatus = deriveFinancialStatus('payment', p, reversal);

    const studentUser = p.student;
    const profile = profileByUser.get(String(studentUser?._id ?? studentUser));

    rows.push({
      id: String(p._id),
      type: 'payment',
      settlementOption: p.method, // 'wallet' | 'gateway'
      method: p.method,
      reference: p.reference ?? `ATTEMPT-${p.attempt}`,
      amount: p.amount,
      amountEgp: p.amount / 100,
      status: derivedStatus,
      rawStatus: p.status,
      date: p.completedAt ?? p.createdAt,
      createdAt: p.createdAt,
      requestId: String(p.request?._id ?? p.request),
      student: {
        id: String(studentUser?._id ?? studentUser),
        studentId: profile?.studentId ?? 'N/A',
        fullName: studentUser?.fullName ?? 'Student',
        email: studentUser?.email ?? '',
      },
      request: p.request ? {
        totalHours: p.request.totalHours,
        decision: p.request.decision,
        cancelledAt: p.request.cancelledAt,
      } : null,
      reversal: reversal ? {
        kind: reversal.kind,
        amountEgp: reversal.amount / 100,
        performedBy: reversal.performedBy?.fullName ?? 'Staff',
        reason: reversal.reason,
        date: reversal.createdAt,
      } : null,
      canRefund: p.status === 'succeeded' && !reversal,
      canCancel: false,
    });
  }

  for (const c of charges) {
    const reversal = reversalByRecord.get(String(c._id));
    const derivedStatus = deriveFinancialStatus('deferred', c, reversal);

    const studentUser = c.student;
    const profile = profileByUser.get(String(studentUser?._id ?? studentUser));

    rows.push({
      id: String(c._id),
      type: 'deferred',
      settlementOption: 'deferred',
      method: 'deferred',
      reference: c.reference,
      amount: c.amount,
      amountEgp: c.amount / 100,
      status: derivedStatus,
      rawStatus: c.status,
      date: c.confirmedAt ?? c.createdAt,
      createdAt: c.createdAt,
      requestId: String(c.request?._id ?? c.request),
      installment: c.installment,
      student: {
        id: String(studentUser?._id ?? studentUser),
        studentId: profile?.studentId ?? 'N/A',
        fullName: studentUser?.fullName ?? 'Student',
        email: studentUser?.email ?? '',
      },
      request: c.request ? {
        totalHours: c.request.totalHours,
        decision: c.request.decision,
        cancelledAt: c.request.cancelledAt,
      } : null,
      reversal: reversal ? {
        kind: reversal.kind,
        amountEgp: reversal.amount / 100,
        performedBy: reversal.performedBy?.fullName ?? 'Staff',
        reason: reversal.reason,
        date: reversal.createdAt,
      } : null,
      canRefund: false,
      canCancel: c.status === 'outstanding' && !reversal,
    });
  }

  // Filter in memory for combined list
  let filtered = rows;

  if (status) {
    filtered = filtered.filter((r) => r.status.toLowerCase() === status.toLowerCase());
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter((r) =>
      r.student.studentId.toLowerCase().includes(q)
      || r.student.fullName.toLowerCase().includes(q)
      || r.requestId.toLowerCase().includes(q)
      || r.reference.toLowerCase().includes(q)
    );
  }

  // Sort newest first
  filtered.sort((a, b) => new Date(b.date) - new Date(a.date));

  return filtered;
}

// The complete details of one extra-hours financial record, addressed by its own type
// and id. `ownerId` restricts the lookup to that student's own records: the owner is
// part of the query, so somebody else's record is simply not found (#97/#101).
export async function loadFinancialRecordDetail(recordType, recordId, { ownerId = null } = {}) {
  if (!FINANCIAL_RECORD_TYPES.includes(recordType)) {
    throw new BadRequestError('Choose a payment or a deferred charge.');
  }

  const isPayment = recordType === 'payment';
  const Model = isPayment ? ExtraHoursPayment : DeferredCharge;
  const query = ownerId
    ? Model.findOne({ _id: recordId, student: ownerId })
    : Model.findById(recordId);
  query
    .populate('student', 'fullName email')
    // The nested populates must hang off the parent populate: a chained
    // `populate('request.requestedBy')` is silently ignored.
    .populate({
      path: 'request',
      populate: [
        { path: 'items.course', select: 'code name creditHours' },
        { path: 'requestedBy', select: 'fullName email role' },
        { path: 'decidedBy', select: 'fullName email role' },
        { path: 'cancelledBy', select: 'fullName email role' },
        { path: 'term', select: 'academicYear season' },
      ],
    });
  // Only a wallet payment points at a wallet transaction.
  if (isPayment) query.populate('walletTransaction');
  const record = await query.lean();
  if (!record) return null;

  const reversal = await ExtraHoursReversal.findOne(isPayment ? { payment: record._id } : { deferredCharge: record._id })
    .populate('performedBy', 'fullName email role')
    .lean();

  const studentUser = record.student;
  const studentId = String(studentUser?._id ?? studentUser);
  const profile = await StudentProfile.findOne({ user: studentId }).select('studentId major').lean();
  const request = record.request;

  const detail = {
    id: String(record._id),
    type: recordType,
    reference: record.reference ?? (isPayment ? `ATTEMPT-${record.attempt}` : null),
    amount: record.amount,
    amountEgp: record.amount / 100,
    status: deriveFinancialStatus(recordType, record, reversal),
    rawStatus: record.status,
    settlementOption: isPayment ? record.method : 'deferred',
    method: isPayment ? record.method : 'deferred',
    date: record.completedAt ?? record.confirmedAt ?? record.createdAt ?? null,
    createdAt: record.createdAt ?? null,
    student: {
      id: studentId,
      studentId: profile?.studentId ?? 'N/A',
      major: profile?.major ?? null,
      fullName: studentUser?.fullName ?? 'Student',
      email: studentUser?.email ?? '',
    },
    term: request?.term
      ? { id: String(request.term._id), academicYear: request.term.academicYear, season: request.term.season }
      : null,
    request: request ? {
      id: String(request._id),
      version: request.__v ?? 0,
      totalHours: request.totalHours,
      totalAmount: request.totalAmount,
      totalAmountEgp: request.totalAmount / 100,
      decision: request.decision ?? null,
      decisionNote: request.decisionNote ?? null,
      decidedBy: staffView(request.decidedBy),
      decidedAt: request.decidedAt ?? null,
      requestedBy: staffView(request.requestedBy),
      settlementOption: request.settlementOption ?? null,
      activatedAt: request.activatedAt ?? null,
      revokedAt: request.revokedAt ?? null,
      cancelledAt: request.cancelledAt ?? null,
      cancelledBy: staffView(request.cancelledBy),
      cancelReason: request.cancelReason ?? null,
      items: (request.items ?? []).map((item) => ({
        courseId: String(item.course?._id ?? item.course),
        code: item.course?.code ?? 'N/A',
        name: item.course?.name ?? 'Course',
        creditHours: item.course?.creditHours ?? null,
        hours: item.hours,
        kind: item.kind,
        unitPrice: item.unitPrice,
        unitPriceEgp: item.unitPrice / 100,
        subtotal: item.subtotal,
        subtotalEgp: item.subtotal / 100,
      })),
    } : null,
    payment: isPayment ? {
      attempt: record.attempt,
      method: record.method,
      status: record.status,
      reference: record.reference ?? null,
      completedAt: record.completedAt ?? null,
      // The wallet ledger entry of a wallet payment. The transaction reference the
      // student sees is the payment reference above.
      walletTransaction: record.walletTransaction ? {
        id: String(record.walletTransaction._id),
        type: record.walletTransaction.type,
        amount: record.walletTransaction.amount,
        amountEgp: record.walletTransaction.amount / 100,
        balanceAfter: record.walletTransaction.balanceAfter,
        createdAt: record.walletTransaction.createdAt ?? null,
      } : null,
    } : null,
    deferred: isPayment ? null : {
      installment: {
        label: record.installment?.label ?? null,
        dueDate: record.installment?.dueDate ?? null,
      },
      confirmedAt: record.confirmedAt ?? null,
      cancelledAt: record.cancelledAt ?? null,
    },
    reversal: reversal ? {
      kind: reversal.kind,
      amount: reversal.amount,
      amountEgp: reversal.amount / 100,
      performedBy: staffView(reversal.performedBy),
      reason: reversal.reason ?? null,
      date: reversal.createdAt ?? null,
    } : null,
    canRefund: isPayment && request?.decision === 'approved' && record.status === 'succeeded' && !reversal,
    canCancel: !isPayment && request?.decision === 'approved' && record.status === 'outstanding' && !reversal,
  };

  return detail;
}

// #101 Staff details of one extra-hours financial record. The record is addressed by
// its own type and id; no student or staff identity is accepted from the client, and
// the read never mutates a financial record.
export async function getFinancialRecordDetails(recordType, recordId, actor) {
  assertFinanceAccess(actor);
  const detail = await loadFinancialRecordDetail(recordType, recordId);
  if (!detail) {
    throw new NotFoundError(recordType === 'payment'
      ? 'That extra-hours payment could not be found.'
      : 'That deferred charge could not be found.');
  }
  return detail;
}

// #102 Refund a paid charge or cancel an unpaid deferred charge for an eligible request
export async function refundOrCancelCharge(requestId, { reason, recordId }, actor) {
  assertFinanceAccess(actor, 'Only a Coordinator or Administrator can refund or cancel extra-hours charges.');

  const session = await mongoose.startSession();
  session.startTransaction();
  let released = [];

  try {
    const request = await ExtraHoursRequest.findById(requestId).session(session);
    if (!request) throw new NotFoundError('Extra-hours request not found.');

    if (request.decision !== 'approved') {
      throw new BadRequestError('Only approved requests can have payments or charges reversed.');
    }

    // Cancel the request if not already marked cancelled
    if (!request.cancelledAt) {
      request.cancelledAt = new Date();
      request.cancelledBy = actor.id;
      request.cancelReason = (reason ?? 'Cancelled prior to reversal').trim();
    }

    // Check if paid
    const payment = await ExtraHoursPayment.findOne({
      request: requestId,
      status: 'succeeded',
    }).session(session);

    // Check if deferred charge
    const charge = await DeferredCharge.findOne({
      request: requestId,
    }).session(session);

    if (!payment && !charge) {
      throw new BadRequestError('No settled payment or deferred charge found for this request.');
    }

    if (recordId && String((payment ?? charge)._id) !== recordId.toLowerCase()) {
      throw new ConflictError('This record is no longer the eligible settlement for the request.');
    }

    let reversalRecord = null;

    if (payment) {
      // Check for double refund
      const existingReversal = await ExtraHoursReversal.findOne({ payment: payment._id }).session(session);
      if (existingReversal) {
        throw new ConflictError('This extra-hours payment has already been refunded.');
      }

      // Credit student's wallet
      let wallet = await Wallet.findOne({ student: request.student }).session(session);
      if (!wallet) {
        wallet = (await Wallet.create([{ student: request.student, balance: 0 }], { session }))[0];
      }

      const balanceAfter = wallet.balance + payment.amount;
      wallet.balance = balanceAfter;
      await wallet.save({ session });

      const [tx] = await WalletTransaction.create(
        [
          {
            wallet: wallet._id,
            type: 'refundCredit',
            amount: payment.amount,
            balanceAfter,
            related: { kind: 'extraHoursReversal', item: request._id },
          },
        ],
        { session }
      );

      [reversalRecord] = await ExtraHoursReversal.create(
        [
          {
            request: request._id,
            student: request.student,
            kind: 'refund',
            payment: payment._id,
            walletTransaction: tx._id,
            amount: payment.amount,
            performedBy: actor.id,
            reason: reason ?? 'Request cancelled',
          },
        ],
        { session }
      );
    } else if (charge) {
      // Check for double cancellation
      const existingReversal = await ExtraHoursReversal.findOne({ deferredCharge: charge._id }).session(session);
      if (existingReversal || charge.status === 'cancelled') {
        throw new ConflictError('This deferred charge has already been cancelled.');
      }

      charge.status = 'cancelled';
      charge.cancelledAt = new Date();
      await charge.save({ session });

      [reversalRecord] = await ExtraHoursReversal.create(
        [
          {
            request: request._id,
            student: request.student,
            kind: 'deferredCancellation',
            deferredCharge: charge._id,
            amount: charge.amount,
            performedBy: actor.id,
            reason: reason ?? 'Request cancelled',
          },
        ],
        { session }
      );
    }

    // Revoke the extra hours on the request
    request.revokedAt = new Date();
    await request.save({ session });

    // Revoke any unapplied schedule additions linked to this extraHoursRequest, giving back their seats.
    // A processed schedule has already applied them, so it must be reopened first.
    const schedule = await Schedule.findOne({
      student: request.student,
      term: request.term,
    }).session(session);

    if (schedule?.entries?.length) {
      const previous = schedule.toObject().entries;
      const remainingEntries = previous.filter(
        (entry) => String(entry.extraHoursRequest ?? '') !== String(request._id)
      );
      if (remainingEntries.length !== previous.length) {
        if (schedule.processedAt) {
          throw new ConflictError('Reopen the student\'s processed schedule before reversing these extra hours.');
        }
        released = await syncSeats(previous, remainingEntries, session);
        schedule.entries = remainingEntries;
        // The contents changed, so a schedule already shared with the student returns to Draft.
        schedule.readyForReviewAt = null;
        schedule.readyForReviewBy = null;
        await schedule.save({ session });
      }
    }

    await session.commitTransaction();
    announceFreedSeats(released);
    return reversalRecord;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

// #127 Export filtered extra-hours financial records as CSV
export async function exportFinancialRecords(filters = {}, actor) {
  const records = await listFinancialRecords(filters, actor);

  const escapeCsv = (str) => {
    if (str == null) return '';
    const text = neutraliseFormula(str);
    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const headers = [
    'Reference',
    'Date',
    'Student ID',
    'Student Name',
    'GUC Email',
    'Request ID',
    'Settlement Option',
    'Amount (EGP)',
    'Status',
    'Reversal Type',
    'Reversed By',
    'Reversal Reason',
  ];

  const rows = records.map((r) => [
    escapeCsv(r.reference),
    escapeCsv(new Date(r.date).toISOString().split('T')[0]),
    escapeCsv(r.student.studentId),
    escapeCsv(r.student.fullName),
    escapeCsv(r.student.email),
    escapeCsv(r.requestId),
    escapeCsv(r.settlementOption),
    escapeCsv(r.amountEgp.toFixed(2)),
    escapeCsv(r.status),
    escapeCsv(r.reversal?.kind ?? ''),
    escapeCsv(r.reversal?.performedBy ?? ''),
    escapeCsv(r.reversal?.reason ?? ''),
  ]);

  const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
  const filename = `extra-hours-financial-records-${new Date().toISOString().split('T')[0]}.csv`;

  return { filename, csvContent };
}
