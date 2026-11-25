import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreatePlan, validateDeletePlan, validatePlanDecision, validatePlanStudent, validateSubmitPlan, validateSubmittedPlansQuery, validateSuggestPlan, validateUpdatePlan } from '../middleware/graduationPlanValidation.js';
import * as graduationPlanController from '../controllers/graduationPlan.controller.js';

// Requirements: #103 create, #104 update, #105 delete and #106 save a draft; #107 submit a graduation plan (Advisor);
// the planner's "Suggest plan" (#103, saves nothing); #111 filter and #112 search submitted plans;
// #114 an advising student views their accepted plan; #110 list submitted plans (Advisor: own, Coordinator: all); #113 list pending plans and accept or reject one (Coordinator). Roles are set per route: a router-wide
// Advisor guard would also lock the Coordinator out of the decision routes.
const router = Router();
router.use(requireAuth);

const advisor = requireRole('advisor');
const coordinator = requireRole('coordinator');

router.get('/students/:studentId/options', advisor, validatePlanStudent, graduationPlanController.getPlanningOptions);
router.get('/mine', requireRole('student'), graduationPlanController.getMyAcceptedPlan);
router.post('/students/:studentId/suggestion', advisor, validateSuggestPlan, graduationPlanController.suggestPlan);
router.get('/submitted', requireRole('advisor', 'coordinator'), validateSubmittedPlansQuery, graduationPlanController.listSubmittedPlans);
router.get('/submitted/advisors', coordinator, graduationPlanController.listPlanAdvisors);
router.get('/pending', coordinator, graduationPlanController.listPendingPlans);
router.post('/', advisor, validateCreatePlan, graduationPlanController.createPlan);
router.put('/:planId', advisor, validateUpdatePlan, graduationPlanController.updatePlan);
router.delete('/:planId', advisor, validateDeletePlan, graduationPlanController.deletePlan);
router.post('/:planId/submit', advisor, validateSubmitPlan, graduationPlanController.submitPlan);
router.patch('/:planId/decision', coordinator, validatePlanDecision, graduationPlanController.decidePlan);

export default router;
