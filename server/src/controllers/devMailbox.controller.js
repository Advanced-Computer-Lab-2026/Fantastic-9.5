import * as devMailboxService from '../services/devMailbox.service.js';
import * as mailboxAuthService from '../services/mailboxAuth.service.js';
import { setMailboxCookie, clearMailboxCookie } from '../config/mailboxSession.js';
import { sendSuccess } from '../utils/response.js';

// A random security question for the address.
export async function getAccess(req, res) {
  sendSuccess(res, await mailboxAuthService.getAccessOptions(req.valid.email));
}

export async function unlock(req, res) {
  const { email, token } = await mailboxAuthService.unlockMailbox(req.valid);
  setMailboxCookie(res, token);
  sendSuccess(res, { email });
}

// Signed-in users unlock their own mailbox without the security question.
export async function openOwn(req, res) {
  const { email, token } = mailboxAuthService.openOwnMailbox(req.user);
  setMailboxCookie(res, token);
  sendSuccess(res, { email });
}

export async function lock(req, res) {
  clearMailboxCookie(res);
  sendSuccess(res, { message: 'Mailbox signed out.' });
}

// Only the address unlocked by this session's cookie can be read.
export async function getMailbox(req, res) {
  sendSuccess(res, await devMailboxService.listDevMailbox(req.mailbox.email));
}
