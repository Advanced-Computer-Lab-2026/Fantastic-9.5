import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreatePlan, validatePlanStudent } from '../middleware/graduationPlanValidation.js';
import * as graduationPlanController from '../controllers/graduationPlan.controller.js';

// Requirements: #103 create a graduation plan (Advisor).
const router = Router();
router.use(requireAuth, requireRole('advisor'));

router.get('/students/:studentId/options', validatePlanStudent, graduationPlanController.getPlanningOptions);
router.post('/', validateCreatePlan, graduationPlanController.createPlan);

export default router;
