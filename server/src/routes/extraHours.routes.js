import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateSettlementQuery, validateSettlementChoice } from '../middleware/extraHoursSettlementValidation.js';
import { getMyRequests, chooseSettlement } from '../controllers/extraHours.controller.js';

const router = Router();
router.use(requireAuth, requireRole('student'));
router.get('/me', validateSettlementQuery, getMyRequests);
router.put('/:requestId/settlement-choice', validateSettlementQuery, validateSettlementChoice, chooseSettlement);
export default router;
