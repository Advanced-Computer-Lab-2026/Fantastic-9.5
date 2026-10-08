import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validatePreferenceQuery, validatePreferences } from '../middleware/preferenceValidation.js';
import { getMine, saveMine, getStudentPreferences } from '../controllers/preference.controller.js';

// TODO: preference routes (paths + auth/role/validation middleware only)
// Requirements: #57 submit or update my preferences before the advising deadline, #58 view a student's preferences (advisor, coordinator).
const router = Router();
router.get('/me', requireAuth, requireRole('student'), validatePreferenceQuery, getMine);
router.put('/me', requireAuth, requireRole('student'), validatePreferences, saveMine);
router.get('/:studentId', requireAuth, requireRole('advisor', 'coordinator'), getStudentPreferences);

export default router;
