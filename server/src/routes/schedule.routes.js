import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateAssignmentStudent, validateAssignmentOptions, validateGroupAssignment, validateScheduleView, validateSwapRequest, validateSwapCompletion } from '../middleware/scheduleValidation.js';
import { getAssignmentOptions, assignGroup, getMySchedule, getMySwapRequest, getSwapOptions, getStudentSchedule, createSwapRequest, withdrawSwapRequest, getSwapCandidates, completeSwapRequest, getMySwapRequestHistory } from '../controllers/schedule.controller.js';

// TODO: schedule routes (paths + auth/role/validation middleware only)
// Requirements: #30 assign or reassign normal students to a group, #31 view a weekly schedule, #32 registered courses and credit hours, #33 registered course details, #34 eligible swap groups, #35 whole-schedule swap request, #36 eligible open swap requests, #37 complete an eligible whole-schedule swap, #38 my swap request history, #39 withdraw my own open swap request, #49 download/print schedule.
const router = Router();
router.get('/me', requireAuth, requireRole('student'), validateScheduleView, getMySchedule);
router.get('/me/swap-options', requireAuth, requireRole('student'), validateScheduleView, getSwapOptions);
router.get('/me/swap-request', requireAuth, requireRole('student'), validateScheduleView, getMySwapRequest);
router.post('/me/swap-request', requireAuth, requireRole('student'), validateSwapRequest, createSwapRequest);
// #39 withdraws the student's own open request; no id is accepted by design.
router.delete('/me/swap-request', requireAuth, requireRole('student'), validateScheduleView, withdrawSwapRequest);
// #38 lists the student's own requests with their group details and statuses.
router.get('/me/swap-request-history', requireAuth, requireRole('student'), validateScheduleView, getMySwapRequestHistory);
router.get('/me/swap-requests', requireAuth, requireRole('student'), validateScheduleView, getSwapCandidates);
router.post('/me/swap-requests/:requestId/complete', requireAuth, requireRole('student'), validateSwapCompletion, completeSwapRequest);
router.get('/students/:studentId', requireAuth, requireRole('advisor', 'coordinator', 'admin'), validateAssignmentStudent, validateScheduleView, getStudentSchedule);
router.get('/students/:studentId/group-options', requireAuth, requireRole('coordinator'), validateAssignmentStudent, validateAssignmentOptions, getAssignmentOptions);
router.put('/students/:studentId/group', requireAuth, requireRole('coordinator'), validateAssignmentStudent, validateGroupAssignment, assignGroup);

export default router;
