import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as calendarController from '../controllers/calendar.controller.js';

const router = Router();
router.get('/status', requireAuth, requireRole('student', 'advisor'), calendarController.status);
router.get('/oauth/:provider', requireAuth, requireRole('student', 'advisor'), calendarController.startOAuth);
router.get('/oauth/:provider/callback', requireAuth, requireRole('student', 'advisor'), calendarController.callback);
router.post('/sync', requireAuth, requireRole('student'), calendarController.sync);
router.delete('/events', requireAuth, requireRole('student'), calendarController.unsync);
router.delete('/connection', requireAuth, requireRole('student', 'advisor'), calendarController.disconnect);
export default router;
