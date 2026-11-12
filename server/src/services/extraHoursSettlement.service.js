import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { EXTRA_HOURS_SETTLEMENT_OPTIONS, WALLET_CURRENCY, WALLET_MINOR_UNIT_FACTOR } from '../constants/academicRules.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

const fields = 'term items totalHours totalAmount decision settlementOption withdrawnAt activatedAt revokedAt cancelledAt decidedAt decisionNote createdAt __v';
const populate = [
  { path: 'term', select: 'academicYear season' },
  { path: 'items.course', select: 'code name' },
];

export async function requireAdvisingStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only advising students can choose how to settle extra hours.');
  const profile = await StudentProfile.findOne({ user: actor.id }).select('studentType').lean();
  if (!profile) throw new NotFoundError('Your student profile is unavailable. Contact an Administrator.');
  if (profile.studentType !== 'advising') throw new ForbiddenError('Extra-hours settlement is available only to advising students.');
}

function toRequest(request) {
  const canChoose = request.decision === 'approved' && !request.settlementOption && !request.withdrawnAt
    && !request.activatedAt && !request.revokedAt && !request.cancelledAt;
  // These labels describe only the choice step. A choice is never evidence of payment or deferral.
  const choiceStatus = request.cancelledAt || request.revokedAt || request.withdrawnAt ? 'Unavailable'
    : request.activatedAt ? 'Extra hours active'
    : request.settlementOption === 'payNow' ? 'Awaiting Payment'
    : request.settlementOption === 'deferred' ? 'Awaiting Installment Confirmation' : 'Awaiting Payment Choice';
  return {
    _id: String(request._id), term: request.term, items: request.items,
    totalHours: request.totalHours, totalAmount: request.totalAmount,
    decisionNote: request.decisionNote, decidedAt: request.decidedAt, createdAt: request.createdAt,
    settlementOption: request.settlementOption ?? null, version: request.__v ?? 0, canChoose, choiceStatus,
  };
}

export async function getMySettlementRequests(actor) {
  await requireAdvisingStudent(actor);
  const requests = await ExtraHoursRequest.find({ student: actor.id, decision: 'approved' })
    .select(fields).populate(populate).sort({ createdAt: -1, _id: -1 }).lean();
  return { requests: requests.map(toRequest), settlementOptions: EXTRA_HOURS_SETTLEMENT_OPTIONS,
    currency: WALLET_CURRENCY, minorUnitFactor: WALLET_MINOR_UNIT_FACTOR };
}

export async function confirmSettlementChoice(requestId, { settlementOption, expectedVersion }, actor) {
  await requireAdvisingStudent(actor);
  // Single-document compare-and-set: approval, ownership and the absence of a choice must still
  // hold when written. No wallet, payment, installment, schedule or seat is changed by #90.
  const request = await ExtraHoursRequest.findOneAndUpdate({
    _id: requestId, student: actor.id, decision: 'approved', settlementOption: null,
    withdrawnAt: null, activatedAt: null, revokedAt: null, cancelledAt: null,
    ...(expectedVersion === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: expectedVersion }),
  }, { $set: { settlementOption }, $inc: { __v: 1 } }, { new: true, runValidators: true })
    .select(fields).populate(populate).lean();
  if (!request) {
    const owned = await ExtraHoursRequest.findOne({ _id: requestId, student: actor.id }).select('_id').lean();
    if (!owned) throw new NotFoundError('This extra-hours request was not found. Reload your requests.');
    throw new ConflictError('This request changed, already has a payment choice, or is no longer available. Reload before continuing.');
  }
  return { request: toRequest(request) };
}
