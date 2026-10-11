import { Router } from 'express';
import * as devMailboxController from '../controllers/devMailbox.controller.js';
import {
  requireDevMailbox, requireMailboxSession, validateAccessQuery, validateUnlockBody,
} from '../middleware/mailboxAuth.js';

// Development mailbox for password-reset OTPs. Not behind requireAuth: it is unlocked
// by answering a random security question (any answer works) and uses its own cookie.
// Hidden in production.
const router = Router();
router.use(requireDevMailbox);
router.get('/access', validateAccessQuery, devMailboxController.getAccess);
router.post('/login', validateUnlockBody, devMailboxController.unlock);
router.post('/logout', devMailboxController.lock);
router.get('/', requireMailboxSession, devMailboxController.getMailbox);

export default router;
