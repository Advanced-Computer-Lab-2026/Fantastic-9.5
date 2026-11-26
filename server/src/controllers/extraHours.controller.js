import { getMySettlementRequests, confirmSettlementChoice } from '../services/extraHoursSettlement.service.js';
import { cancelGatewayPayment, checkPayment, getPaymentOptions, handleSandboxPaymentEvent,
  retryGatewayPayment, startPayment } from '../services/extraHoursPayment.service.js';
import { confirmInstallment, getInstallmentOptions } from '../services/extraHoursInstallment.service.js';
import { getExtraHoursDocument } from '../services/extraHoursDocument.service.js';
import { getMyExtraHoursHistory, getMyFinancialRecordDetails } from '../services/extraHoursStudentHistory.service.js';
import * as extraHoursService from '../services/extraHours.service.js';
import { getExtraHoursRequest, listExtraHoursRequests } from '../services/extraHoursRequestList.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';
import { EXTRA_HOURS_SETTLEMENT_OPTIONS, EXTRA_HOURS_SETTLEMENT_STATUS, REQUEST_DECISIONS } from '../constants/academicRules.js';

export async function getMyRequests(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getMySettlementRequests(req.user));
}

export async function getMyHistory(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getMyExtraHoursHistory(req.user));
}

// #97/#101 One of the student's own payment or deferred-charge records.
export async function getMyRecordDetails(req, res) {
  res.set('Cache-Control', 'no-store');
  const { recordType, recordId } = req.params;
  sendSuccess(res, await getMyFinancialRecordDetails(recordType, recordId, req.user));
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
  sendSuccess(res, await checkPayment(req.params.requestId, req.user, req.body?.recordId));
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

// Coordinator request directory (#84–#86)
export async function searchRequests(req, res) {
  const { search = '', page = '1', advisor = '', decision = '', settlementOption = '', settlementStatus = '' } = req.query;
  const keys = ['search', 'page', 'advisor', 'decision', 'settlementOption', 'settlementStatus'];
  if (Object.keys(req.query).some((key) => !keys.includes(key))
    || typeof search !== 'string' || search.trim().length > SEARCH_MAX_LENGTH) {
    throw new BadRequestError(`Search by student ID with at most ${SEARCH_MAX_LENGTH} characters.`);
  }
  const pageNumber = Number(page);
  if (typeof page !== 'string' || !/^\d+$/.test(page) || !Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    throw new BadRequestError('The page number is not valid.');
  }
  if (typeof advisor !== 'string' || (advisor && !/^[a-f\d]{24}$/i.test(advisor))) {
    throw new BadRequestError('Choose a valid requesting Advisor.');
  }
  if (!['', 'pending', 'withdrawn', ...REQUEST_DECISIONS].includes(decision)) {
    throw new BadRequestError('Choose a valid Coordinator decision.');
  }
  if (!['', 'unchosen', ...EXTRA_HOURS_SETTLEMENT_OPTIONS].includes(settlementOption)) {
    throw new BadRequestError('Choose a valid settlement option.');
  }
  if (!['', ...Object.keys(EXTRA_HOURS_SETTLEMENT_STATUS)].includes(settlementStatus)) {
    throw new BadRequestError('Choose a valid settlement status.');
  }
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await listExtraHoursRequests({
    search: search.trim(), page: pageNumber, advisor, decision, settlementOption,
    settlementStatus: settlementStatus ? EXTRA_HOURS_SETTLEMENT_STATUS[settlementStatus] : '',
  }, req.user));
}

// One request in the Coordinator directory, for its details page (#86).
export async function getRequestDetails(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.requestId)) throw new BadRequestError('Choose a valid extra-hours request.');
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getExtraHoursRequest(req.params.requestId, req.user));
}

// Get eligibility options & allowances for an advising student
export async function getOptions(req, res) {
  const { studentId } = req.params;
  const termId = req.query.termId;
  const options = await extraHoursService.getOptionsForStaff(studentId, termId, req.user);
  sendSuccess(res, options);
}

// Calculate itemized pricing preview for candidate courses
export async function previewPricing(req, res) {
  const { studentId } = req.params;
  const { courseIds } = req.body;
  const preview = await extraHoursService.previewPricingForStaff(studentId, courseIds, req.user);
  sendSuccess(res, preview);
}

// #83 Request extra credit hours (Advisor)
export async function requestExtraHours(req, res) {
  const { studentId } = req.params;
  const { termId, courseIds } = req.body;
  const request = await extraHoursService.requestExtraHours(studentId, { termId, courseIds }, req.user);
  sendSuccess(res, request, 201);
}

// #87 Coordinator approve or reject
export async function decideRequest(req, res) {
  const { requestId } = req.params;
  const { decision, decisionNote } = req.body;
  const decided = await extraHoursService.decideExtraHoursRequest(requestId, { decision, decisionNote }, req.user);
  sendSuccess(res, decided);
}

export async function withdrawRequest(req, res) {
  if (Object.keys(req.query).length || (req.body !== undefined
    && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length))) {
    throw new BadRequestError('Withdrawing a request requires only the request ID.');
  }
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await extraHoursService.withdrawExtraHoursRequest(req.params.requestId, req.user));
}

// #95 View all extra-hours requests for a student
export async function getRequests(req, res) {
  const { studentId } = req.params;
  const requests = await extraHoursService.getExtraHoursRequests(studentId, req.user);
  sendSuccess(res, requests);
}

// Cancel an approved request
export async function cancelRequest(req, res) {
  const { requestId } = req.params;
  const { reason } = req.body;
  const cancelled = await extraHoursService.cancelApprovedRequest(requestId, reason, req.user);
  sendSuccess(res, cancelled);
}
