import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Requirement #1: Log in using GUC email and password
router.post('/login', authController.login);

// Requirement #3: Log out from the system
router.post('/logout', requireAuth, authController.logout);

// Requirement #2: Reset password using OTP
router.post('/forgot-password', authController.requestPasswordReset);
router.post('/reset-password', authController.resetPassword);

// Rehydrate user profile / check authentication state
router.get('/me', requireAuth, authController.getMe);

export default router;
