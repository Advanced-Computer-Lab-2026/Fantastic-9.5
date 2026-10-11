import { ReceivedEmail } from '../models/ReceivedEmail.js';
import { NotFoundError } from '../utils/errors.js';

// Development mailbox backed by ReceivedEmail. The OTP flow stores just a bcrypt
// hash, so the readable message is kept here for the public #mailbox page.
// Disabled when NODE_ENV is "production" — otherwise anyone could read any OTP.
const MAX_MESSAGES = 20;
const RETENTION_MS = 24 * 60 * 60 * 1000;

export function isDevMailboxEnabled() {
  return process.env.NODE_ENV !== 'production';
}

export async function deliverToDevMailbox({ to, userId = null, kind = 'other', subject, text }) {
  if (!isDevMailboxEnabled()) return;
  await ReceivedEmail.create({
    toEmail: to,
    user: userId,
    kind,
    subject,
    body: text,
    expiresAt: new Date(Date.now() + RETENTION_MS),
  });
}

export async function listDevMailbox(email) {
  if (!isDevMailboxEnabled()) throw new NotFoundError('The development mailbox is not available.');
  const emails = await ReceivedEmail.find({ toEmail: email }).sort({ createdAt: -1 }).limit(MAX_MESSAGES).lean();
  return {
    email,
    messages: emails.map((mail) => ({
      id: String(mail._id),
      to: mail.toEmail,
      kind: mail.kind,
      subject: mail.subject,
      text: mail.body,
      receivedAt: mail.createdAt,
    })),
  };
}
