import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as notificationController from '../controllers/notification.controller.js';

// #5: Every active role can access only its own notifications.
const router = Router();
router.get('/unread-count', requireAuth, notificationController.getUnreadCount);
router.get('/', requireAuth, notificationController.listNotifications);
router.get('/:notificationId', requireAuth, notificationController.getNotification);
router.patch('/read-all', requireAuth, notificationController.markAllAsRead);
router.patch('/:notificationId/read', requireAuth, notificationController.markAsRead);
router.patch('/:notificationId/unread', requireAuth, notificationController.markAsUnread);

export default router;
