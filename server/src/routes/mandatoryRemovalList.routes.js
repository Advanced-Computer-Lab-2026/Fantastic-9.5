import { Router } from 'express';
import * as mandatoryRemovalListController from '../controllers/mandatoryRemovalList.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// Requirements #65–#68: list, search, filter and open removal requests (Coordinator only).
// Requesting (#64) and deciding (#69) a removal live under /api/students/advising/:userId.
const router = Router();

router.use(requireAuth, requireRole('coordinator'));
router.get('/', mandatoryRemovalListController.listRemovalRequests);
router.get('/:requestId', mandatoryRemovalListController.getRemovalRequestDetails);

export default router;
