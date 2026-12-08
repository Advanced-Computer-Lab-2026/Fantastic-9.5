import { Router } from 'express';
import * as waitlistController from '../controllers/waitlist.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { rejectQuery, validateIds, validateJoinWaitlist } from '../middleware/seatManagementValidation.js';

// Group waitlists for advising students (advising type and ownership are checked in the service).
const router = Router();

router.use(requireAuth, requireRole('student'));
router.get('/me', rejectQuery, waitlistController.listMine);
router.get('/me/options', rejectQuery, waitlistController.getOptions);
router.post('/', rejectQuery, validateJoinWaitlist, waitlistController.join);
router.delete('/:entryId', validateIds, waitlistController.leave);

export default router;
