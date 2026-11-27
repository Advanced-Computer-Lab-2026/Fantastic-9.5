import { Router, raw } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateSettlementQuery, validateSettlementChoice, validateExtraHoursRequestId,
  validatePaymentStart, validatePaymentCheck, validateGatewayRetry, validateGatewayCancellation,
  validateInstallmentConfirmation } from '../middleware/extraHoursSettlementValidation.js';
import { validateFinancialRecordParams } from '../middleware/extraHoursFinanceValidation.js';
import * as extraHoursController from '../controllers/extraHours.controller.js';
import * as extraHoursFinanceController from '../controllers/extraHoursFinance.controller.js';
import { getMyRequests, chooseSettlement, paymentOptions, pay, refreshPayment, retryPayment, cancelPayment, installmentOptions,
  deferPayment, settlementDocument, sandboxWebhook } from '../controllers/extraHours.controller.js';

export const extraHoursWebhookRoutes = Router();
extraHoursWebhookRoutes.post('/stripe/webhook', raw({ type: 'application/json' }), sandboxWebhook);

const router = Router();

// Staff routes. Registered before the student-only guard below.
router.get('/requests', requireAuth, requireRole('coordinator'), extraHoursController.searchRequests);
router.get('/requests/:requestId', requireAuth, requireRole('coordinator'), extraHoursController.getRequestDetails);
router.get('/finance/records', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.listRecords);
// #101 the complete details of one record, addressed by its type and id.
router.get('/finance/records/:recordType/:recordId', requireAuth, requireRole('coordinator', 'admin'),
  validateFinancialRecordParams, extraHoursFinanceController.getRecordDetails);
router.post('/finance/:requestId/refund-or-cancel', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.refundOrCancel);
router.get('/finance/export', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.exportCsv);
router.get('/students/:studentId/options', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.getOptions);
router.post('/students/:studentId/preview', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.previewPricing);
router.post('/students/:studentId', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.requestExtraHours);
router.get('/students/:studentId', requireAuth, extraHoursController.getRequests);
router.patch('/:requestId/decision', requireAuth, requireRole('coordinator', 'admin'), extraHoursController.decideRequest);
router.post('/:requestId/withdraw', requireAuth, requireRole('advisor'),
  validateExtraHoursRequestId, extraHoursController.withdrawRequest);
router.post('/:requestId/cancel', requireAuth, requireRole('coordinator', 'admin'), extraHoursController.cancelRequest);

// Student settlement and payment routes
router.use(requireAuth, requireRole('student'));
router.get('/me', validateSettlementQuery, getMyRequests);
router.get('/me/history', validateSettlementQuery, extraHoursController.getMyHistory);
// #97/#101 one of the student's own records, addressed by its type and id.
router.get('/me/history/:recordType/:recordId', validateFinancialRecordParams,
  extraHoursController.getMyRecordDetails);
const validateRequest = [validateSettlementQuery, validateExtraHoursRequestId];
router.put('/:requestId/settlement-choice', ...validateRequest, validateSettlementChoice, chooseSettlement);
router.get('/:requestId/payment', ...validateRequest, paymentOptions);
router.post('/:requestId/payment', ...validateRequest, validatePaymentStart, pay);
router.post('/:requestId/payment/check', ...validateRequest, validatePaymentCheck, refreshPayment);
router.post('/:requestId/payment/retry', ...validateRequest, validateGatewayRetry, retryPayment);
router.post('/:requestId/payment/cancel', ...validateRequest, validateGatewayCancellation, cancelPayment);
router.get('/:requestId/installment', ...validateRequest, installmentOptions);
router.post('/:requestId/installment', ...validateRequest, validateInstallmentConfirmation, deferPayment);
router.get('/:requestId/document', ...validateRequest, settlementDocument);
export default router;
