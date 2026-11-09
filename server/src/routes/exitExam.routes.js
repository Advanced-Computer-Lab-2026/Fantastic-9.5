import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateExitExamRequest, validateExitExamStudent } from '../middleware/exitExamValidation.js';
import * as exitExamController from '../controllers/exitExam.controller.js';

// Requirements: #108 request an exit exam for an advising student (Advisor).
const router = Router();
router.use(requireAuth, requireRole('advisor'));

router.get('/students/:studentId', validateExitExamStudent, exitExamController.getExitExamOptions);
router.post('/', validateExitExamRequest, exitExamController.requestExitExam);

export default router;
