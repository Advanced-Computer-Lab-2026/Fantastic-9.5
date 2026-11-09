import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreatePlan, validateDeletePlan, validatePlanStudent, validateUpdatePlan } from '../middleware/graduationPlanValidation.js';
import * as graduationPlanController from '../controllers/graduationPlan.controller.js';

// Requirements: #103 create, #104 update and #105 delete a draft graduation plan (Advisor).
const router = Router();
router.use(requireAuth, requireRole('advisor'));

router.get('/students/:studentId/options', validatePlanStudent, graduationPlanController.getPlanningOptions);
router.post('/', validateCreatePlan, graduationPlanController.createPlan);
router.put('/:planId', validateUpdatePlan, graduationPlanController.updatePlan);
router.delete('/:planId', validateDeletePlan, graduationPlanController.deletePlan);

export default router;
