import mongoose from 'mongoose';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { activateExtraHours, planExtraHoursActivation } from './extraHoursActivation.service.js';
import { requireAdvisingStudent } from './extraHoursSettlement.service.js';

const open = { decision: 'approved', settlementOption: 'deferred', withdrawnAt: null, revokedAt: null, cancelledAt: null };
const eligible = (request) => request.decision === 'approved' && !request.withdrawnAt && !request.revokedAt && !request.cancelledAt;
const validAmount = (amount) => Number.isSafeInteger(amount) && amount > 0;
const campusDate = new Intl.DateTimeFormat('en', { timeZone: UNIVERSITY_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

function nextInstallment() {
  const dueDate = process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE?.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate ?? '')) return null;
  const stored = new Date(`${dueDate}T00:00:00Z`);
  if (Number.isNaN(stored.getTime()) || stored.toISOString().slice(0, 10) !== dueDate) return null;
  const parts = Object.fromEntries(campusDate.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  if (dueDate < `${parts.year}-${parts.month}-${parts.day}`) return null;
  return { label: 'Next university installment', dueDate };
}

async function loadRequest(id, student, session = null) {
  const request = await ExtraHoursRequest.findOne({ _id: id, student }).session(session).lean();
  if (!request) throw new NotFoundError('This extra-hours request was not found.');
  if (request.settlementOption !== 'deferred') {
    throw new ConflictError('Choose Next university installment on the approved request before confirming.');
  }
  return request;
}

function savedCharge(request, session = null) {
  return DeferredCharge.findOne({ request: request._id, student: request.student })
    .sort({ confirmedAt: -1 }).session(session).lean();
}

function installmentView(request, charge, installment = null) {
  const active = eligible(request) && Boolean(request.activatedAt);
  const canReview = eligible(request) && !request.activatedAt && !charge && validAmount(request.totalAmount);
  return {
    amount: request.totalAmount, version: request.__v ?? 0, activated: active, canReview,
    installment: canReview ? installment : null,
    charge: charge ? { id: String(charge._id), amount: charge.amount, status: charge.status, installment: {
      label: charge.installment.label, dueDate: new Date(charge.installment.dueDate).toISOString().slice(0, 10),
    } } : null,
  };
}

export async function getInstallmentOptions(id, actor) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  return installmentView(request, await savedCharge(request), nextInstallment());
}

export async function confirmInstallment(id, { expectedVersion, expectedDueDate }, actor) {
  await requireAdvisingStudent(actor);
  return mongoose.connection.transaction(async (session) => {
    const request = await loadRequest(id, actor.id, session);
    if (!eligible(request)) throw new ConflictError('This request is no longer available for installment confirmation.');
    const existing = await savedCharge(request, session);
    if (existing?.status === 'outstanding' && request.activatedAt) return installmentView(request, existing);
    if (existing || request.activatedAt) throw new ConflictError('This request already has a settlement record. Contact your Advisor if it looks incorrect.');
    if ((request.__v ?? 0) !== expectedVersion) throw new ConflictError('The approved request changed. Reload it before confirming.');
    if (!validAmount(request.totalAmount)) throw new ConflictError('This request has no valid approved amount.');
    const installment = nextInstallment();
    if (!installment) throw new ConflictError('The next university installment date is unavailable. Contact the university before confirming.');
    if (installment.dueDate !== expectedDueDate) throw new ConflictError('The installment date changed. Reload and review the new date before confirming.');
    const payment = await ExtraHoursPayment.exists({ request: request._id, status: { $in: ['pending', 'succeeded'] } }).session(session);
    if (payment) throw new ConflictError('A payment already exists for this request. Contact your Advisor before continuing.');
    const plan = await planExtraHoursActivation(request, session);
    // Claim the same request used by pay-now settlement. If charge creation fails, the draft
    // and activation roll back. A concurrent confirmation reloads the saved charge on retry.
    await activateExtraHours(request, plan, { ...open, activatedAt: null }, session);
    const confirmedAt = new Date();
    const [charge] = await DeferredCharge.create([{
      request: request._id, student: request.student, amount: request.totalAmount, status: 'outstanding', confirmedAt,
      installment: { ...installment, dueDate: new Date(`${installment.dueDate}T00:00:00Z`) },
      reference: `installment-${request._id}`,
    }], { session });
    return installmentView({ ...request, activatedAt: confirmedAt, __v: (request.__v ?? 0) + 1 }, charge);
  });
}
