import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// TODO: user routes (paths + auth/role/validation middleware only)
// Requirements: #4 view my own profile, #10 activate/deactivate a user account (admin).
const router = Router();

router.get('/me', requireAuth, userController.getOwnProfile);

router.patch('/:userId/status', requireAuth, requireRole('admin'), userController.updateAccountStatus);

export default router;
