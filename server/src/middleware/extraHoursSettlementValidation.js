import { EXTRA_HOURS_SETTLEMENT_OPTIONS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

export function validateSettlementQuery(req, res, next) {
  if (Object.keys(req.query).length) throw new BadRequestError('Extra-hours settlement does not accept query parameters.');
  next();
}

export function validateSettlementChoice(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.requestId)) throw new BadRequestError('Choose a valid extra-hours request.');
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
