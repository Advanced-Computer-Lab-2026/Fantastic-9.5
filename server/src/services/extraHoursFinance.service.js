// Financial records, reversals (#102) and CSV export (#127) for extra hours.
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
import { startOfCampusDay } from '../utils/campusDate.js';
import { neutraliseFormula } from '../utils/csv.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

// List extra-hours financial records with search and filter (#98-#101)
export async function listFinancialRecords(filters = {}, actor) {
  if (!actor || !['coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Only a Coordinator or Administrator can access extra-hours financial records.');
  }

  const { search, fromDate, toDate, settlementOption, status } = filters;

  // Find payments and deferred charges
  const paymentQuery = {};
  const chargeQuery = {};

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

  const reversalByPayment = new Map(
    reversals.filter((r) => r.payment).map((r) => [String(r.payment), r])
  );
  const reversalByCharge = new Map(
    reversals.filter((r) => r.deferredCharge).map((r) => [String(r.deferredCharge), r])
  );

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
    const reversal = reversalByPayment.get(String(p._id));
    let derivedStatus = p.status;
    if (reversal) derivedStatus = 'refunded';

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
    const reversal = reversalByCharge.get(String(c._id));
    let derivedStatus = c.status;
    if (reversal || c.status === 'cancelled') derivedStatus = 'cancelled';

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

// #102 Refund a paid charge or cancel an unpaid deferred charge for an eligible request
export async function refundOrCancelCharge(requestId, { reason }, actor) {
  if (!actor || !['coordinator', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Only a Coordinator or Administrator can refund or cancel extra-hours charges.');
  }

  const session = await mongoose.startSession();
  session.startTransaction();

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
        await syncSeats(previous, remainingEntries, session);
        schedule.entries = remainingEntries;
        // The contents changed, so a schedule already shared with the student returns to Draft.
        schedule.readyForReviewAt = null;
        schedule.readyForReviewBy = null;
        await schedule.save({ session });
      }
    }

    await session.commitTransaction();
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
