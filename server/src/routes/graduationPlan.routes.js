import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreatePlan, validateDeletePlan, validatePlanDecision, validatePlanStudent, validateSubmitPlan, validateUpdatePlan } from '../middleware/graduationPlanValidation.js';
import * as graduationPlanController from '../controllers/graduationPlan.controller.js';

// Requirements: #103 create, #104 update, #105 delete and #106 save a draft; #107 submit a graduation plan (Advisor).
const router = Router();
router.use(requireAuth, requireRole('advisor'));

router.get('/students/:studentId/options', validatePlanStudent, graduationPlanController.getPlanningOptions);
router.get('/pending', requireRole('coordinator'), graduationPlanController.listPendingPlans);
router.post('/', validateCreatePlan, graduationPlanController.createPlan);
router.put('/:planId', validateUpdatePlan, graduationPlanController.updatePlan);
router.delete('/:planId', validateDeletePlan, graduationPlanController.deletePlan);
router.post('/:planId/submit', validateSubmitPlan, graduationPlanController.submitPlan);
router.patch('/:planId/decision', requireRole('coordinator'), validatePlanDecision, graduationPlanController.decidePlan);

export default router;
