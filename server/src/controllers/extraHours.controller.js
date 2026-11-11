import { getMySettlementRequests, confirmSettlementChoice } from '../services/extraHoursSettlement.service.js';
import { cancelGatewayPayment, checkPayment, getPaymentOptions, handleSandboxPaymentEvent,
  retryGatewayPayment, startPayment } from '../services/extraHoursPayment.service.js';
import { confirmInstallment, getInstallmentOptions } from '../services/extraHoursInstallment.service.js';
import { getExtraHoursDocument } from '../services/extraHoursDocument.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMyRequests(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getMySettlementRequests(req.user));
}

export async function chooseSettlement(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await confirmSettlementChoice(req.params.requestId, req.body, req.user));
}

export async function paymentOptions(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getPaymentOptions(req.params.requestId, req.user));
}

export async function pay(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await startPayment(req.params.requestId, req.body, req.user));
}

export async function refreshPayment(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await checkPayment(req.params.requestId, req.user));
}

export async function retryPayment(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await retryGatewayPayment(req.params.requestId, req.body, req.user));
}

export async function cancelPayment(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await cancelGatewayPayment(req.params.requestId, req.body, req.user));
}

export async function installmentOptions(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getInstallmentOptions(req.params.requestId, req.user));
}

export async function deferPayment(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await confirmInstallment(req.params.requestId, req.body, req.user));
}

export async function settlementDocument(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getExtraHoursDocument(req.params.requestId, req.user));
}

export async function sandboxWebhook(req, res) {
  await handleSandboxPaymentEvent(req.body, req.get('stripe-signature'));
  sendSuccess(res, { received: true });
}
