import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreatePlan, validatePlanStudent, validateUpdatePlan } from '../middleware/graduationPlanValidation.js';
import * as graduationPlanController from '../controllers/graduationPlan.controller.js';

// Requirements: #103 create and #104 update a draft graduation plan (Advisor).
const router = Router();
router.use(requireAuth, requireRole('advisor'));

router.get('/students/:studentId/options', validatePlanStudent, graduationPlanController.getPlanningOptions);
router.post('/', validateCreatePlan, graduationPlanController.createPlan);
router.put('/:planId', validateUpdatePlan, graduationPlanController.updatePlan);

export default router;
