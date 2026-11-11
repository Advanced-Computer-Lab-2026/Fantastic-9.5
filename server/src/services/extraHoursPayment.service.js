import mongoose from 'mongoose';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { AppError, ConflictError, NotFoundError } from '../utils/errors.js';
import { activateExtraHours, planExtraHoursActivation, versionFilter } from './extraHoursActivation.service.js';
import { requireAdvisingStudent } from './extraHoursSettlement.service.js';
import { sandboxAvailable, createSandboxCheckout, getSandboxCheckout, checkSandboxCheckout, checkoutLink, verifySandboxEvent } from './stripeSandbox.service.js';

const payable = { decision: 'approved', settlementOption: 'payNow', activatedAt: null, withdrawnAt: null, revokedAt: null, cancelledAt: null };
const isPayable = (request) => Object.entries(payable).every(([key, value]) => value === null ? request[key] == null : request[key] === value);
const recoveryWindow = 23 * 60 * 60 * 1000; // Stay within Stripe's 24-hour idempotency retention window.

async function loadRequest(id, student, session = null) {
  const request = await ExtraHoursRequest.findOne({ _id: id, student }).session(session).lean();
  if (!request) throw new NotFoundError('This extra-hours request was not found.');
  if (request.settlementOption !== 'payNow') throw new ConflictError('Confirm Pay now on the approved request before choosing a payment method.');
  return request;
}

const latestPayment = (request, session = null) => ExtraHoursPayment.findOne({ request: request._id, student: request.student })
  .sort({ attempt: -1 }).session(session).lean();

function paymentView(request, payment) {
  return {
    payment: payment ? { method: payment.method, status: payment.status } : null,
    activated: Boolean(request.activatedAt && !request.revokedAt),
    canStart: isPayable(request) && !payment,
    canResume: isPayable(request) && payment?.method === 'gateway' && payment.status === 'pending' && sandboxAvailable(),
    canCheck: payment?.method === 'gateway' && ((payment.status === 'pending' && Boolean(payment.reference))
      || (payment.status === 'succeeded' && isPayable(request))),
    version: request.__v ?? 0,
  };
}

export async function getPaymentOptions(id, actor) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  const [payment, wallet] = await Promise.all([latestPayment(request), Wallet.findOne({ student: actor.id }).select('balance').lean()]);
  return { ...paymentView(request, payment), amount: request.totalAmount, balance: wallet?.balance ?? 0, gatewayAvailable: sandboxAvailable() };
}

async function walletPayment(request, plan, session) {
  const amount = request.totalAmount;
  const wallet = await Wallet.findOneAndUpdate({ student: request.student, balance: { $gte: amount } },
    { $inc: { balance: -amount } }, { new: true, session }).lean();
  if (!wallet) throw new ConflictError('Your wallet balance is too low for the full approved amount. Choose the sandbox gateway or check your balance.');
  const paymentId = new mongoose.Types.ObjectId();
  const [debit] = await WalletTransaction.create([{ wallet: wallet._id, type: 'paymentDebit', amount,
    balanceAfter: wallet.balance, related: { kind: 'extraHoursPayment', item: paymentId } }], { session });
  await ExtraHoursPayment.create([{ _id: paymentId, request: request._id, student: request.student, amount,
    method: 'wallet', status: 'succeeded', attempt: 1, reference: `wallet-${debit._id}`, walletTransaction: debit._id,
    completedAt: new Date() }], { session });
  await activateExtraHours(request, plan, payable, session);
  return { payment: { method: 'wallet', status: 'succeeded' }, activated: true };
}

async function preparePayment(id, actor, method, expectedVersion) {
  return mongoose.connection.transaction(async (session) => {
    const request = await loadRequest(id, actor.id, session);
    const existing = await latestPayment(request, session);
    if (existing?.status === 'succeeded') return { result: paymentView(request, existing) };
    if (!isPayable(request)) throw new ConflictError('This approved request is no longer available for payment.');
    if (existing) {
      if (existing.status === 'pending' && existing.method === 'gateway' && method === 'gateway'
        && existing.amount === request.totalAmount) return { gateway: existing };
      throw new ConflictError('A payment attempt already exists. Check its status before continuing.');
    }
    if ((request.__v ?? 0) !== expectedVersion) throw new ConflictError('The approved request changed. Reload it before paying.');
    if (!Number.isSafeInteger(request.totalAmount) || request.totalAmount <= 0) throw new ConflictError('This request has no valid approved amount.');
    const plan = await planExtraHoursActivation(request, session);
    if (method === 'wallet') return { result: await walletPayment(request, plan, session) };
    // Serialize starting checkout against wallet payment and edits to the approved request.
    const locked = await ExtraHoursRequest.updateOne({ _id: id, student: actor.id, ...payable, ...versionFilter(expectedVersion) },
      { $inc: { __v: 1 } }, { session });
    if (!locked.matchedCount) throw new ConflictError('This request changed before checkout could start. Reload it.');
    const [payment] = await ExtraHoursPayment.create([{ request: id, student: actor.id,
      amount: request.totalAmount, method: 'gateway', status: 'pending', attempt: 1 }], { session });
    return { gateway: payment };
  });
}

async function activateVerifiedPayment(payment) {
  try {
    return await mongoose.connection.transaction(async (session) => {
      const request = await loadRequest(payment.request, payment.student, session);
      if (request.activatedAt && !request.revokedAt) return paymentView(request, payment);
      if (!isPayable(request) || request.totalAmount !== payment.amount) {
        return { ...paymentView(request, payment), activationIssue: 'The approved request changed. Contact your Advisor about this payment.' };
      }
      const plan = await planExtraHoursActivation(request, session);
      await activateExtraHours(request, plan, payable, session);
      return paymentView({ ...request, activatedAt: new Date(), __v: (request.__v ?? 0) + 1 }, payment);
    });
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    // Stripe has already accepted the sandbox payment. Keep that fact even if the draft needs repair.
    return { payment: { method: 'gateway', status: 'succeeded' }, activated: false, activationIssue: error.message, canCheck: true };
  }
}

async function reconcileCheckout(payment, checkout, includeCheckoutLink = false) {
  checkSandboxCheckout(checkout, payment);
  let status = 'pending';
  if (checkout.status === 'complete' && checkout.payment_status === 'paid') status = 'succeeded';
  else if (checkout.status === 'expired' && checkout.payment_status === 'unpaid') status = 'cancelled';
  const current = await ExtraHoursPayment.findOneAndUpdate({ _id: payment._id, status: 'pending',
    $or: [{ reference: null }, { reference: checkout.id }] }, { $set: {
    reference: checkout.id, status, ...(status === 'pending' ? {} : { completedAt: new Date() }),
  } }, { new: true }).lean() ?? await ExtraHoursPayment.findById(payment._id).lean();
  if (!current || current.reference !== checkout.id) throw new ConflictError('This sandbox checkout is no longer linked to the request.');
  if (current.status === 'succeeded') return activateVerifiedPayment(current);
  const request = await loadRequest(current.request, current.student);
  const result = paymentView(request, current);
  if (includeCheckoutLink && result.canResume && checkout.status === 'open' && checkout.payment_status === 'unpaid'
    && current.amount === request.totalAmount) result.checkoutUrl = checkoutLink(checkout);
  return result;
}

export async function startPayment(id, { method, expectedVersion }, actor) {
  await requireAdvisingStudent(actor);
  if (method === 'gateway' && !sandboxAvailable()) throw new AppError('Sandbox checkout is not configured. Choose wallet payment if available.', 503);
  const { result, gateway } = await preparePayment(id, actor, method, expectedVersion);
  if (result) return result;
  if (!gateway.reference && Date.now() - new Date(gateway.createdAt).getTime() >= recoveryWindow) {
    throw new ConflictError('This checkout could not be recovered safely. Contact support before starting another payment.');
  }
  const checkout = gateway.reference ? await getSandboxCheckout(gateway.reference) : await createSandboxCheckout(gateway);
  return reconcileCheckout(gateway, checkout, true);
}

export async function checkPayment(id, actor) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  const payment = await latestPayment(request);
  if (payment?.method !== 'gateway') return paymentView(request, payment);
  if (payment.status === 'succeeded' && isPayable(request)) return activateVerifiedPayment(payment);
  if (payment.status !== 'pending' || !payment.reference) return paymentView(request, payment);
  return reconcileCheckout(payment, await getSandboxCheckout(payment.reference));
}

export async function handleSandboxPaymentEvent(raw, signature) {
  const event = verifySandboxEvent(raw, signature);
  const object = event?.data?.object;
  if (event?.livemode !== false || !['checkout.session.completed', 'checkout.session.expired'].includes(event.type)
    || !/^[a-f\d]{24}$/i.test(object?.client_reference_id ?? '') || !/^[a-f\d]{24}$/i.test(object?.metadata?.extra_hours_request ?? '')) return;
  const payment = await ExtraHoursPayment.findOne({ _id: object.client_reference_id,
    request: object.metadata.extra_hours_request, method: 'gateway' }).lean();
  if (!payment || (payment.reference && payment.reference !== object.id)) return;
  const result = await reconcileCheckout(payment, await getSandboxCheckout(object.id));
  if (result.activationIssue) throw new AppError('Payment verified; schedule activation is pending.', 503);
}
