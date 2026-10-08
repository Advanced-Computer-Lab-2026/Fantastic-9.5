import { Router } from 'express';
import * as advisorController from '../controllers/advisor.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('coordinator'));

router.get('/', advisorController.listEligibleAdvisors);
router.get('/lookup', advisorController.lookupAdvisor);
router.post('/', advisorController.addAdvisor);
router.patch('/remove', advisorController.removeAdvisor);
router.post('/notify', advisorController.retryMembershipEmail);

export default router;
