import { MAILBOX_SESSION_TTL_SECONDS } from '../constants/mailboxSecurity.js';

// Separate httpOnly cookie for the dev mailbox, so unlocking a mailbox never logs
// anyone into the scheduling system and vice versa.
export const MAILBOX_COOKIE = 'mailbox_session';

const options = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
};

export function setMailboxCookie(res, token) {
  res.cookie(MAILBOX_COOKIE, token, { ...options, maxAge: MAILBOX_SESSION_TTL_SECONDS * 1000 });
}

export function clearMailboxCookie(res) {
  res.clearCookie(MAILBOX_COOKIE, options);
}
