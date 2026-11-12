import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateExitExamDecision, validateExitExamRequest, validateExitExamStudent } from '../middleware/exitExamValidation.js';
import * as exitExamController from '../controllers/exitExam.controller.js';

// Requirements: #108 request an exit exam for an advising student (Advisor).
const router = Router();
router.use(requireAuth);

router.get('/students/:studentId', requireRole('advisor'), validateExitExamStudent, exitExamController.getExitExamOptions);
router.post('/', requireRole('advisor'), validateExitExamRequest, exitExamController.requestExitExam);
router.get('/pending', requireRole('coordinator'), exitExamController.listPendingExitExams);
router.patch('/:requestId/decision', requireRole('coordinator'), validateExitExamDecision, exitExamController.decideExitExam);

export default router;
