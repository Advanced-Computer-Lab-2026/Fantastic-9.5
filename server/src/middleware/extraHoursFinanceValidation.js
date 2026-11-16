import { FINANCIAL_RECORD_TYPES } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

// #101 One extra-hours financial record is addressed by its type and its own id.
// Nothing else is accepted: no student id, no staff id, no filters.
export function validateFinancialRecordParams(req, res, next) {
  const { recordType, recordId } = req.params;
  if (Object.keys(req.query).length) {
    throw new BadRequestError('The financial record details do not accept filters.');
  }
  if (!FINANCIAL_RECORD_TYPES.includes(recordType)) {
    throw new BadRequestError('Choose a payment or a deferred charge.');
  }
  if (!/^[a-f\d]{24}$/i.test(recordId)) {
    throw new BadRequestError('Choose a valid financial record.');
  }
  next();
}
