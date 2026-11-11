import { EXTRA_HOURS_SETTLEMENT_OPTIONS, PAYMENT_METHODS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

export function validateSettlementQuery(req, res, next) {
  if (Object.keys(req.query).length) throw new BadRequestError('Extra-hours settlement does not accept query parameters.');
  next();
}

export function validateExtraHoursRequestId(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.requestId)) throw new BadRequestError('Choose a valid extra-hours request.');
  next();
}

export function validateSettlementChoice(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['settlementOption', 'expectedVersion'].includes(key))) {
    throw new BadRequestError('Submit only your payment choice and the request version.');
  }
  if (!EXTRA_HOURS_SETTLEMENT_OPTIONS.includes(body.settlementOption)) {
    throw new BadRequestError('Choose Pay now or Next university installment.');
  }
  if (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    throw new BadRequestError('Reload the request to confirm its latest version.');
  }
  req.body = { settlementOption: body.settlementOption, expectedVersion: body.expectedVersion };
  next();
}

export function validatePaymentStart(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['method', 'expectedVersion'].includes(key))
    || !PAYMENT_METHODS.includes(body.method)) throw new BadRequestError('Choose wallet or sandbox gateway payment.');
  if (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    throw new BadRequestError('Reload the approved request before paying.');
  }
  req.body = { method: body.method, expectedVersion: body.expectedVersion };
  next();
}

export function validatePaymentCheck(req, res, next) {
  if (req.body !== undefined && (!req.body || typeof req.body !== 'object'
    || Array.isArray(req.body) || Object.keys(req.body).length)) throw new BadRequestError('Checking payment requires no payment details.');
  next();
}

function validGatewayAttempt(body, keys) {
  return body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).every((key) => keys.includes(key))
    && Number.isSafeInteger(body.expectedAttempt) && body.expectedAttempt > 0;
}

export function validateGatewayRetry(req, res, next) {
  const body = req.body;
  if (!validGatewayAttempt(body, ['expectedAttempt', 'expectedVersion']) || body.expectedAttempt >= Number.MAX_SAFE_INTEGER
    || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    throw new BadRequestError('Reload payment options before retrying the last sandbox attempt.');
  }
  req.body = { expectedAttempt: body.expectedAttempt, expectedVersion: body.expectedVersion };
  next();
}

export function validateGatewayCancellation(req, res, next) {
  const body = req.body;
  if (!validGatewayAttempt(body, ['expectedAttempt'])) throw new BadRequestError('Reload payment options before cancelling the sandbox checkout.');
  req.body = { expectedAttempt: body.expectedAttempt };
  next();
}

export function validateInstallmentConfirmation(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['expectedVersion', 'expectedDueDate'].includes(key))
    || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0
    || typeof body.expectedDueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.expectedDueDate)) {
    throw new BadRequestError('Reload the approved request and review the next installment before confirming.');
  }
  req.body = { expectedVersion: body.expectedVersion, expectedDueDate: body.expectedDueDate };
  next();
}
