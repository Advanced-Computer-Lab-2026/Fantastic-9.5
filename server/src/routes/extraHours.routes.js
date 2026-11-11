import { Router, raw } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateSettlementQuery, validateSettlementChoice, validateExtraHoursRequestId,
  validatePaymentStart, validatePaymentCheck, validateGatewayRetry, validateGatewayCancellation,
  validateInstallmentConfirmation } from '../middleware/extraHoursSettlementValidation.js';
import { getMyRequests, chooseSettlement, paymentOptions, pay, refreshPayment, retryPayment, cancelPayment, installmentOptions,
  deferPayment, settlementDocument, sandboxWebhook } from '../controllers/extraHours.controller.js';

export const extraHoursWebhookRoutes = Router();
extraHoursWebhookRoutes.post('/stripe/webhook', raw({ type: 'application/json' }), sandboxWebhook);

const router = Router();
router.use(requireAuth, requireRole('student'));
router.get('/me', validateSettlementQuery, getMyRequests);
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
