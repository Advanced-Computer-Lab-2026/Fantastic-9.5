import { Router } from 'express';
import * as copilotController from '../controllers/copilot.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  validateApply, validateEmptyBody, validateGenerate, validateRunParam, validateStudentParam,
} from '../middleware/copilotValidation.js';

// Schedule Copilot for an advising student's draft: constraints, options and applying one (Advisor, Coordinator).
const router = Router();
const staff = [requireAuth, requireRole('advisor', 'coordinator')];

router.get('/students/:studentId/context', ...staff, validateStudentParam, copilotController.getContext);
router.post('/students/:studentId/note-constraints', ...staff, validateStudentParam, validateEmptyBody, copilotController.readNote);
router.post('/students/:studentId/runs', ...staff, validateStudentParam, validateGenerate, copilotController.generate);
router.get('/runs/:runId', ...staff, validateRunParam, copilotController.getRun);
router.post('/runs/:runId/apply', ...staff, validateRunParam, validateApply, copilotController.apply);

export default router;
