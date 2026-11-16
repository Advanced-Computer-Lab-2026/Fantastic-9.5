import { Router } from 'express';
import * as mandatoryRemovalListController from '../controllers/mandatoryRemovalList.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// Requirements: #65 list mandatory-course removal requests, #66 search them (Coordinator only).
// Requesting (#64) and deciding (#69) a removal live under /api/students/advising/:userId.
const router = Router();

router.use(requireAuth, requireRole('coordinator'));
router.get('/', mandatoryRemovalListController.listRemovalRequests);

export default router;
