import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as extraHoursController from '../controllers/extraHours.controller.js';
import * as extraHoursFinanceController from '../controllers/extraHoursFinance.controller.js';

const router = Router();

// Financial records and export (#98-#102, #127)
router.get('/finance/records', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.listRecords);
router.post('/finance/:requestId/refund-or-cancel', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.refundOrCancel);
router.get('/finance/export', requireAuth, requireRole('coordinator', 'admin'), extraHoursFinanceController.exportCsv);

// Eligibility options & pricing preview (#83)
router.get('/students/:studentId/options', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.getOptions);
router.post('/students/:studentId/preview', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.previewPricing);

// Requests: create (#83) and list (#95)
router.post('/students/:studentId', requireAuth, requireRole('advisor', 'coordinator', 'admin'), extraHoursController.requestExtraHours);
router.get('/students/:studentId', requireAuth, extraHoursController.getRequests);

// Decisions (#87) and cancellation
router.patch('/:requestId/decision', requireAuth, requireRole('coordinator', 'admin'), extraHoursController.decideRequest);
router.post('/:requestId/cancel', requireAuth, requireRole('coordinator', 'admin'), extraHoursController.cancelRequest);

export default router;
