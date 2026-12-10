import * as work from '../controllers/advisingWork.controller.js';
import { Router } from 'express';
import * as studentController from '../controllers/student.controller.js';
import * as advisingScheduleController from '../controllers/advisingSchedule.controller.js';
import * as mandatoryRemovalController from '../controllers/mandatoryRemoval.controller.js';
import * as courseRequestController from '../controllers/courseRequest.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCourseRequestDecision, validateIds } from '../middleware/seatManagementValidation.js';

// TODO: student routes (paths + auth/role/validation middleware only)
// Requirements: #6-#9 list/search/filter/open students (coordinator, admin), #50-#53 list/search/filter/open advising students (advisor), #14 assign or reassign an advisor, #15 view my advisor, #54 academic history, #55-#56 transcript by academic year and PDF, #61 mandatory-course candidates.
const router = Router();
router.get('/:userId/advising-info', requireAuth, requireRole('advisor', 'coordinator', 'admin'), work.details);
router.put('/:userId/bachelor-project', requireAuth, requireRole('advisor', 'coordinator'), work.project);
router.get('/:userId/slot-requests', requireAuth, requireRole('advisor', 'coordinator'), work.pending);
router.get('/me/slot-preview/:offering/:type/:slot', requireAuth, requireRole('student'), work.preview);
router.post('/me/slot-requests', requireAuth, requireRole('student'), work.submit);
router.get('/slot-requests/:id/alternatives', requireAuth, requireRole('advisor', 'coordinator'), work.compare);
router.patch('/slot-requests/:id/decision', requireAuth, requireRole('advisor', 'coordinator'), work.decide);
// Course requests from advising students: the Advisor (or a Coordinator) approves or rejects them.
router.get('/:userId/course-requests', requireAuth, requireRole('advisor', 'coordinator'), validateIds, courseRequestController.listPending);
router.patch('/course-requests/:requestId/decision', requireAuth, requireRole('advisor', 'coordinator'), validateCourseRequestDecision, courseRequestController.decide);

router.get('/advising', requireAuth, requireRole('advisor', 'coordinator'), studentController.listAdvisingStudents);
router.get('/advising/:userId', requireAuth, requireRole('advisor', 'coordinator'), studentController.getAdvisingStudentDetails);
router.get('/advising/:userId/mandatory-courses', requireAuth, requireRole('advisor', 'coordinator'), studentController.getMandatoryCourses);
// #62, #63, #70, #71, #73, #74 advising schedule editor APIs.
router.get('/advising/:userId/schedule-draft', requireAuth, requireRole('advisor', 'coordinator'), studentController.getAdvisingDraft);
router.post('/advising/:userId/schedule-draft', requireAuth, requireRole('advisor', 'coordinator'), studentController.createAdvisingDraft);
router.put('/advising/:userId/schedule-draft/mandatory-courses', requireAuth, requireRole('advisor', 'coordinator'), studentController.selectMandatoryCourses);
router.post('/advising/:userId/schedule-draft/courses/:courseId', requireAuth, requireRole('advisor', 'coordinator'), studentController.addEligibleCourse);
// #72, #75-#79 draft course removal, lecture/tutorial/lab groups and validation issues.
const advisingStaff = [requireAuth, requireRole('advisor', 'coordinator')];
// #64/#69: student-specific access needed for requesting and deciding removals.
router.get('/advising/:userId/mandatory-course-removals', ...advisingStaff, mandatoryRemovalController.getContext);
router.post('/advising/:userId/mandatory-course-removals', requireAuth, requireRole('advisor'), mandatoryRemovalController.create);
router.patch('/advising/:userId/mandatory-course-removals/:requestId', requireAuth, requireRole('coordinator'), mandatoryRemovalController.decide);
router.delete('/advising/:userId/schedule-draft/courses/:courseId', ...advisingStaff, advisingScheduleController.removeCourse);
router.get('/advising/:userId/schedule-draft/courses/:courseId/slots', ...advisingStaff, advisingScheduleController.getCourseSlots);
router.put('/advising/:userId/schedule-draft/courses/:courseId/slots', ...advisingStaff, advisingScheduleController.assignSlots);
router.delete('/advising/:userId/schedule-draft/courses/:courseId/slots/:slotType', ...advisingStaff, advisingScheduleController.removeSlot);
router.get('/advising/:userId/schedule-draft/validation', ...advisingStaff, advisingScheduleController.getValidationIssues);
// #80-#82: validated review, final processing and reopening with a reason.
router.post('/advising/:userId/schedule-draft/ready-for-review', ...advisingStaff, advisingScheduleController.markReadyForReview);
router.post('/advising/:userId/schedule-draft/process', ...advisingStaff, advisingScheduleController.processSchedule);
router.post('/advising/:userId/schedule-draft/reopen', ...advisingStaff, advisingScheduleController.reopenSchedule);

router.get('/', requireAuth, requireRole('coordinator', 'admin', 'advisor'), studentController.listStudents);
router.get('/:userId/academic-history', requireAuth, requireRole('student', 'advisor', 'coordinator'), studentController.getAcademicHistory);
router.get('/:userId/transcript', requireAuth, requireRole('student', 'advisor', 'coordinator'), studentController.getTranscript);
router.get('/:userId', requireAuth, requireRole('coordinator', 'admin', 'advisor'), studentController.getStudentDetails);
router.patch('/:userId/advisor', requireAuth, requireRole('coordinator'), studentController.assignAdvisor);
// #118: runs the probation warning evaluation for the current term (coordinator/admin).
router.post('/probation-warnings', requireAuth, requireRole('coordinator', 'admin'), studentController.runProbationWarnings);

export default router;
