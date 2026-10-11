import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as devMailboxController from '../controllers/devMailbox.controller.js';
import {
  requireDevMailbox, requireMailboxSession, validateAccessQuery, validateUnlockBody,
} from '../middleware/mailboxAuth.js';

// Development mailbox for OTPs and notifications. Visitors unlock it by answering a random
// security question (any answer works); signed-in users open their own via /open. It uses
// its own cookie.
// Hidden in production.
const router = Router();
router.use(requireDevMailbox);
router.get('/access', validateAccessQuery, devMailboxController.getAccess);
router.post('/login', validateUnlockBody, devMailboxController.unlock);
router.post('/open', requireAuth, devMailboxController.openOwn);
router.post('/logout', devMailboxController.lock);
router.get('/', requireMailboxSession, devMailboxController.getMailbox);

export default router;
