import { Router } from 'express';
import * as activityController from '../controllers/copilotActivity.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateActivityQuery, validateRunParam } from '../middleware/copilotValidation.js';

// Copilot activity for the current term: runs, outcomes and changes after applying (Coordinator).
const router = Router();

router.get('/', requireAuth, requireRole('coordinator'), validateActivityQuery, activityController.list);
router.get('/:runId', requireAuth, requireRole('coordinator'), validateRunParam, activityController.details);

export default router;
