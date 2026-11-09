import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as scheduleActivityController from '../controllers/scheduleActivity.controller.js';

// #123 read-only: entries are recorded automatically by schedule processing and reopening.
const router = Router();

router.use(requireAuth, requireRole('coordinator', 'admin'));
router.get('/', scheduleActivityController.listScheduleActivity);
router.get('/students/:studentId', scheduleActivityController.listStudentScheduleActivity);

export default router;
