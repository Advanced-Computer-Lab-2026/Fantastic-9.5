import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as notificationController from '../controllers/notification.controller.js';

// #5: Every active role can access only its own notifications.
const router = Router();
router.get('/', requireAuth, notificationController.listNotifications);
router.patch('/:notificationId/read', requireAuth, notificationController.markAsRead);

export default router;
