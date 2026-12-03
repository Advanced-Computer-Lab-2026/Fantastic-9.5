// Real email delivery over SMTP (used by the password-reset OTP, #2). Configuration comes from
// the SMTP_* and MAIL_FROM environment variables listed in the README; nothing is hardcoded.
import nodemailer from 'nodemailer';
import { AppError } from '../utils/errors.js';

let transport = null;

export function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      // Port 465 uses implicit TLS; the other common ports upgrade with STARTTLS.
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      ...(process.env.SMTP_USER && { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' } }),
    });
  }
  return transport;
}

// Lets tests (and a changed configuration) build a fresh transport.
export function resetEmailTransport() {
  transport = null;
}

export async function sendEmail({ to, subject, text }) {
  if (!isEmailConfigured()) {
    throw new AppError('Email delivery is not set up on the server. Contact an administrator.', 503);
  }
  // Development only: EMAIL_REDIRECT_TO sends every email to one test inbox, noting the real recipient.
  const redirect = process.env.NODE_ENV !== 'production' && process.env.EMAIL_REDIRECT_TO?.trim();
  if (redirect) {
    text = `[Dev redirect: originally to ${to}]\n\n${text}`;
    to = redirect;
  }
  try {
    await getTransport().sendMail({ from: process.env.MAIL_FROM, to, subject, text });
  } catch (error) {
    console.error('Email delivery failed:', error.message);
    throw new AppError('We could not send the email right now. Please try again in a few minutes.', 502);
  }
}

// "zeyad@example.com" -> "z***@example.com": shown to the user instead of the full address.
export function maskEmail(address) {
  const [name, domain] = address.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}
