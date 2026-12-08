import { Router } from 'express';
import * as seatManagementController from '../controllers/seatManagement.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { rejectQuery, validateIds, validateSeatMove } from '../middleware/seatManagementValidation.js';

// Graduation-priority seating: group rosters, waitlists and moves (Coordinators only).
const router = Router();

router.use(requireAuth, requireRole('coordinator'));
router.get('/offerings', rejectQuery, seatManagementController.listOfferings);
router.get('/offerings/:offeringId/groups/:slotId', validateIds, seatManagementController.getGroup);
router.post('/moves', rejectQuery, validateSeatMove, seatManagementController.move);

export default router;
