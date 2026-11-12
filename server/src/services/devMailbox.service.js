import { ReceivedEmail } from '../models/ReceivedEmail.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { NotFoundError } from '../utils/errors.js';

// Development mailbox backed by ReceivedEmail. The OTP flow stores just a bcrypt
// hash, so the readable message is kept here for the public #mailbox page.
// Disabled when NODE_ENV is "production" — otherwise anyone could read any OTP.
const MAX_MESSAGES = 50;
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

// The mailbox shows both stored emails (OTPs) and the address owner's in-app
// notifications (#5), so every notification also reads as an email here.
export async function listDevMailbox(email) {
  if (!isDevMailboxEnabled()) throw new NotFoundError('The development mailbox is not available.');
  const user = await User.findOne({ email }).select('_id').lean();
  const [emails, notifications] = await Promise.all([
    ReceivedEmail.find({ toEmail: email }).sort({ createdAt: -1 }).limit(MAX_MESSAGES).lean(),
    user
      ? Notification.find({ recipient: user._id }).sort({ createdAt: -1 }).limit(MAX_MESSAGES).lean()
      : [],
  ]);
  const messages = [
    ...emails.map((mail) => ({
      id: `email-${mail._id}`, to: mail.toEmail, kind: mail.kind,
      subject: mail.subject, text: mail.body, receivedAt: mail.createdAt,
    })),
    ...notifications.map((notification) => ({
      id: `notification-${notification._id}`, to: email, kind: 'notification',
      subject: notification.title, text: notification.message, receivedAt: notification.createdAt,
    })),
  ].sort((left, right) => new Date(right.receivedAt) - new Date(left.receivedAt)).slice(0, MAX_MESSAGES);
  return { email, messages };
}
