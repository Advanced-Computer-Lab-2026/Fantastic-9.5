import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateWalletQuery } from '../middleware/walletValidation.js';
import { getMine } from '../controllers/wallet.controller.js';

// #89: read-only access to the signed-in advising student's wallet.
const router = Router();
router.get('/me', requireAuth, requireRole('student'), validateWalletQuery, getMine);

export default router;
