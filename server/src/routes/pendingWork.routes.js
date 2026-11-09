import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as pendingWorkController from '../controllers/pendingWork.controller.js';

// #122 read-only and Coordinator-only: statuses are derived, never edited.
const router = Router();

router.get('/', requireAuth, requireRole('coordinator'), pendingWorkController.getPendingWork);

export default router;
