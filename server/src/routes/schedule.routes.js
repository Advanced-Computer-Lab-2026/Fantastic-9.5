import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateAssignmentStudent, validateAssignmentOptions, validateGroupAssignment, validateScheduleView } from '../middleware/scheduleValidation.js';
import { getAssignmentOptions, assignGroup, getMySchedule, getSwapOptions, getStudentSchedule } from '../controllers/schedule.controller.js';

// TODO: schedule routes (paths + auth/role/validation middleware only)
// Requirements: #30 assign or reassign normal students to a group, #31 view a weekly schedule, #32 registered courses and credit hours, #33 registered course details, #34 eligible swap groups, #49 download/print schedule.
const router = Router();
router.get('/me', requireAuth, requireRole('student'), validateScheduleView, getMySchedule);
router.get('/me/swap-options', requireAuth, requireRole('student'), validateScheduleView, getSwapOptions);
router.get('/students/:studentId', requireAuth, requireRole('advisor', 'coordinator', 'admin'), validateAssignmentStudent, validateScheduleView, getStudentSchedule);
router.get('/students/:studentId/group-options', requireAuth, requireRole('coordinator'), validateAssignmentStudent, validateAssignmentOptions, getAssignmentOptions);
router.put('/students/:studentId/group', requireAuth, requireRole('coordinator'), validateAssignmentStudent, validateGroupAssignment, assignGroup);

export default router;
