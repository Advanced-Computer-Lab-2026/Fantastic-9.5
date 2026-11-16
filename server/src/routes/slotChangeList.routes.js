import { Router } from 'express';
import * as slotChangeListController from '../controllers/slotChangeList.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// Requirements: #43 list slot-change requests, #44 search them, #45 filter them, #46 open one request's details.
// Advisors see their assigned students' requests; Coordinators see all (checked in the service).
const router = Router();

router.use(requireAuth, requireRole('advisor', 'coordinator'));
router.get('/', slotChangeListController.listRequests);
router.get('/:requestId', slotChangeListController.getRequestDetails);

export default router;
