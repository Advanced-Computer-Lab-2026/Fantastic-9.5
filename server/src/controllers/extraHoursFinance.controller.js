// Extra-hours financial records, refunds/cancellations (#102), record details (#101)
// and CSV export (#127)
import * as financeService from '../services/extraHoursFinance.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

// #98-#101 List financial records with search and filter
export async function listRecords(req, res) {
  const records = await financeService.listFinancialRecords(req.query, req.user);
  sendSuccess(res, records);
}

// #101 Complete details of one extra-hours financial record
export async function getRecordDetails(req, res) {
  const { recordType, recordId } = req.params;
  sendSuccess(res, await financeService.getFinancialRecordDetails(recordType, recordId, req.user));
}

// #102 Refund a paid charge or cancel an unpaid deferred charge
export async function refundOrCancel(req, res) {
  const { requestId } = req.params;
  const { reason, recordId } = req.body;
  if (recordId !== undefined && (typeof recordId !== 'string' || !/^[a-f\d]{24}$/i.test(recordId))) {
    throw new BadRequestError('Choose a valid financial record.');
  }
  const reversal = await financeService.refundOrCancelCharge(requestId, { reason, recordId }, req.user);
  sendSuccess(res, reversal);
}

// #127 Export filtered financial records to CSV
export async function exportCsv(req, res) {
  const { filename, csvContent } = await financeService.exportFinancialRecords(req.query, req.user);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvContent);
}
