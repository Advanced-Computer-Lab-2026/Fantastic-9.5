import mongoose from 'mongoose';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { AppError, ConflictError, NotFoundError } from '../utils/errors.js';
import { activateExtraHours, planExtraHoursActivation, versionFilter } from './extraHoursActivation.service.js';
import { requireAdvisingStudent } from './extraHoursSettlement.service.js';
import { sandboxAvailable, createSandboxCheckout, getSandboxCheckout, expireSandboxCheckout, sandboxPaymentInFlight,
  sandboxAttemptStatus, checkSandboxCheckout, checkoutLink, verifySandboxEvent } from './stripeSandbox.service.js';

const payable = { decision: 'approved', settlementOption: 'payNow', activatedAt: null, withdrawnAt: null, revokedAt: null, cancelledAt: null };
const isPayable = (request) => Object.entries(payable).every(([key, value]) => value === null ? request[key] == null : request[key] === value);
const retryable = (payment) => payment?.method === 'gateway' && ['failed', 'cancelled'].includes(payment.status);
const resumable = (payment, request) => payment?.method === 'gateway' && payment.status === 'pending' && payment.amount === request.totalAmount;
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
  const pendingGateway = payment?.method === 'gateway' && payment.status === 'pending';
  const available = sandboxAvailable();
  return {
    payment: payment ? { id: String(payment._id), method: payment.method, status: payment.status, attempt: payment.attempt } : null,
    amount: request.totalAmount,
    activated: Boolean(request.activatedAt && !request.revokedAt),
    canStart: isPayable(request) && !payment,
    canResume: isPayable(request) && resumable(payment, request) && available,
    canRetry: isPayable(request) && retryable(payment) && available,
    canCancel: pendingGateway && Boolean(payment.reference) && available,
    canCheck: payment?.method === 'gateway' && ((payment.status === 'pending' && Boolean(payment.reference))
      || (payment.status === 'succeeded' && isPayable(request))),
    version: request.__v ?? 0,
  };
}

export async function getPaymentOptions(id, actor) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  const [payment, wallet] = await Promise.all([latestPayment(request), Wallet.findOne({ student: actor.id }).select('balance').lean()]);
  return { ...paymentView(request, payment), balance: wallet?.balance ?? 0, gatewayAvailable: sandboxAvailable() };
}

async function walletPayment(request, plan, session) {
  const amount = request.totalAmount;
  const wallet = await Wallet.findOneAndUpdate({ student: request.student, balance: { $gte: amount } },
    { $inc: { balance: -amount } }, { new: true, session }).lean();
  if (!wallet) throw new ConflictError('Your wallet balance is too low for the full approved amount. Choose the sandbox gateway or check your balance.');
  const paymentId = new mongoose.Types.ObjectId();
  const [debit] = await WalletTransaction.create([{ wallet: wallet._id, type: 'paymentDebit', amount,
    balanceAfter: wallet.balance, related: { kind: 'extraHoursPayment', item: paymentId } }], { session });
  const [payment] = await ExtraHoursPayment.create([{ _id: paymentId, request: request._id, student: request.student, amount,
    method: 'wallet', status: 'succeeded', attempt: 1, reference: `wallet-${debit._id}`, walletTransaction: debit._id,
    completedAt: new Date() }], { session });
  await activateExtraHours(request, plan, payable, session);
  return paymentView({ ...request, activatedAt: payment.completedAt, __v: (request.__v ?? 0) + 1 }, payment);
}

async function preparePayment(id, actor, method, expectedVersion, expectedAttempt = null, recordId = null) {
  return mongoose.connection.transaction(async (session) => {
    const request = await loadRequest(id, actor.id, session);
    const existing = await latestPayment(request, session);
    if (recordId && String(existing?._id) !== recordId) {
      throw new ConflictError('The current payment attempt changed. Open its details to continue.');
    }
    if (expectedAttempt === null && existing?.status === 'succeeded') return { result: paymentView(request, existing) };
    if (!isPayable(request)) throw new ConflictError('This approved request is no longer available for payment.');
    const version = request.__v ?? 0;
    if (expectedAttempt !== null) {
      // A second click or a lost response can reopen this retry, but cannot create another one.
      if (resumable(existing, request) && existing.attempt === expectedAttempt + 1
        && version === expectedVersion + 1) return { gateway: existing };
      if (!retryable(existing) || existing.attempt !== expectedAttempt) {
        throw new ConflictError('Retry is only available for the latest failed or cancelled sandbox checkout. Reload payment options.');
      }
      const otherPayment = await ExtraHoursPayment.exists({ request: id, status: { $in: ['pending', 'succeeded'] } }).session(session);
      if (otherPayment) throw new ConflictError('Another payment for this request is pending or already paid. Check its status.');
    } else if (existing) {
      if (method === 'gateway' && resumable(existing, request)) return { gateway: existing };
      throw new ConflictError('A payment attempt already exists. Check its status before continuing.');
    }
    if (version !== expectedVersion) throw new ConflictError('The approved request changed. Reload it before paying.');
    if (!Number.isSafeInteger(request.totalAmount) || request.totalAmount <= 0) throw new ConflictError('This request has no valid approved amount.');
    const plan = await planExtraHoursActivation(request, session);
    if (method === 'wallet') return { result: await walletPayment(request, plan, session) };
    // Serialize starting checkout against wallet payment and edits to the approved request.
    const locked = await ExtraHoursRequest.updateOne({ _id: id, student: actor.id, ...payable, ...versionFilter(expectedVersion) },
      { $inc: { __v: 1 } }, { session });
    if (!locked.matchedCount) throw new ConflictError('This request changed before checkout could start. Reload it.');
    const [payment] = await ExtraHoursPayment.create([{ request: id, student: actor.id,
      amount: request.totalAmount, method: 'gateway', status: 'pending', attempt: (expectedAttempt ?? 0) + 1 }], { session });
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
    return { payment: { id: String(payment._id), method: 'gateway', status: 'succeeded', attempt: payment.attempt }, activated: false,
      activationIssue: error.message, canCheck: true, canStart: false, canResume: false, canRetry: false, canCancel: false };
  }
}

async function reconcileCheckout(payment, checkout, { includeCheckoutLink = false, hadDecline = false } = {}) {
  checkSandboxCheckout(checkout, payment);
  const status = sandboxAttemptStatus(checkout, hadDecline);
  const current = await ExtraHoursPayment.findOneAndUpdate({ _id: payment._id, status: 'pending',
    $or: [{ reference: null }, { reference: checkout.id }] }, { $set: {
    reference: checkout.id, status, ...(status === 'pending' ? {} : { completedAt: new Date() }),
  } }, { new: true }).lean() ?? await ExtraHoursPayment.findById(payment._id).lean();
  if (!current || current.reference !== checkout.id) throw new ConflictError('This sandbox checkout is no longer linked to the request.');
  if (current.status === 'succeeded') return activateVerifiedPayment(current);
  const request = await loadRequest(current.request, current.student);
  const result = paymentView(request, current);
  if (current.status === 'pending' && (checkout.status !== 'open' || sandboxPaymentInFlight(checkout))) {
    result.canResume = false;
    result.canCancel = false;
  }
  if (includeCheckoutLink && result.canResume) result.checkoutUrl = checkoutLink(checkout);
  return result;
}

async function openPreparedPayment({ result, gateway }) {
  if (result) return result;
  if (!gateway.reference && Date.now() - new Date(gateway.createdAt).getTime() >= recoveryWindow) {
    throw new ConflictError('This checkout could not be recovered safely. Contact support before starting another payment.');
  }
  let checkout = gateway.reference ? await getSandboxCheckout(gateway.reference) : await createSandboxCheckout(gateway);
  if (!gateway.reference && typeof checkout?.payment_intent === 'string') {
    checkSandboxCheckout(checkout, gateway);
    checkout = await getSandboxCheckout(checkout.id);
  }
  return reconcileCheckout(gateway, checkout, { includeCheckoutLink: true });
}

export async function startPayment(id, { method, expectedVersion, recordId }, actor) {
  await requireAdvisingStudent(actor);
  if (method === 'gateway' && !sandboxAvailable()) throw new AppError('Sandbox checkout is not configured. Choose wallet payment if available.', 503);
  return openPreparedPayment(await preparePayment(id, actor, method, expectedVersion, null, recordId));
}

export async function retryGatewayPayment(id, { expectedVersion, expectedAttempt }, actor) {
  await requireAdvisingStudent(actor);
  if (!sandboxAvailable()) throw new AppError('Sandbox checkout is not configured. Try again once it is available.', 503);
  return openPreparedPayment(await preparePayment(id, actor, 'gateway', expectedVersion, expectedAttempt));
}

export async function cancelGatewayPayment(id, { expectedAttempt }, actor) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  const payment = await latestPayment(request);
  if (payment?.method !== 'gateway' || payment.attempt !== expectedAttempt) {
    throw new ConflictError('The sandbox attempt changed. Reload payment options before cancelling.');
  }
  if (payment.status !== 'pending') return paymentView(request, payment);
  if (!payment.reference) throw new ConflictError('Continue to checkout to recover this attempt before cancelling it.');
  const checkout = await getSandboxCheckout(payment.reference);
  checkSandboxCheckout(checkout, payment);
  if (checkout.status !== 'open') return reconcileCheckout(payment, checkout);
  if (sandboxPaymentInFlight(checkout)) throw new ConflictError('Stripe is still processing this payment. Check its status before cancelling.');
  let closed;
  try {
    closed = await expireSandboxCheckout(payment.reference);
  } catch (error) {
    // A payment may complete, or an expiration may succeed, as the request times out.
    closed = await getSandboxCheckout(payment.reference);
    if (closed.status === 'open') throw error;
  }
  return reconcileCheckout(payment, closed, { hadDecline: Boolean(checkout.payment_intent?.last_payment_error) });
}

export async function checkPayment(id, actor, recordId) {
  await requireAdvisingStudent(actor);
  const request = await loadRequest(id, actor.id);
  const payment = await latestPayment(request);
  if (recordId && String(payment?._id) !== recordId) {
    throw new ConflictError('The current payment attempt changed. Open its details to check the status.');
  }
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
