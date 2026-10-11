import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as termController from '../controllers/term.controller.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));
router.get('/', termController.listTerms);
router.post('/', termController.createTerm);
router.put('/:termId', termController.updateTerm);

export default router;
