import { User } from '../models/User.js';
import { signMailboxToken } from './session.service.js';
import { SECURITY_QUESTIONS } from '../constants/mailboxSecurity.js';
import { NotFoundError } from '../utils/errors.js';

async function assertActiveUser(email) {
  const user = await User.findOne({ email }).select('isActive');
  if (!user || !user.isActive) {
    throw new NotFoundError('No active account found with that GUC email address.');
  }
}

// Dev-only gate: a random question is shown and nothing is stored or checked, so any
// non-empty answer unlocks the mailbox.
export async function getAccessOptions(email) {
  await assertActiveUser(email);
  const question = SECURITY_QUESTIONS[Math.floor(Math.random() * SECURITY_QUESTIONS.length)];
  return { email, question };
}

export async function unlockMailbox({ email }) {
  await assertActiveUser(email);
  return { email, token: signMailboxToken(email) };
}

// A signed-in user opening their own mailbox needs no question: the app session
// already proves who they are. The caller passes req.user, never a body email.
export function openOwnMailbox(user) {
  const email = user.email.trim().toLowerCase();
  return { email, token: signMailboxToken(email) };
}
