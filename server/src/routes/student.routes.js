import { Router } from 'express';
import * as studentController from '../controllers/student.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// TODO: student routes (paths + auth/role/validation middleware only)
// Requirements: #6-#9 list/search/filter/open students (coordinator, admin), #50-#53 list/search/filter/open advising students (advisor), #14 assign or reassign an advisor, #15 view my advisor, #54 academic history, #55-#56 transcript by academic year and PDF, #61 mandatory-course candidates.
const router = Router();

router.get('/', requireAuth, requireRole('coordinator', 'admin'), studentController.listStudents);
router.get('/:userId', requireAuth, requireRole('coordinator', 'admin'), studentController.getStudentDetails);
router.patch('/:userId/advisor', requireAuth, requireRole('coordinator'), studentController.assignAdvisor);

export default router;
