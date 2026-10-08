import { AppError } from '../utils/errors.js';

// Uses the Resend HTTP API so email delivery does not require another package.
export async function sendEmail({ to, subject, text, idempotencyKey }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new AppError('Email delivery is not configured. Contact an administrator.', 503);
  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError('The email service is unavailable. Please try again.', 502);
  }
  if (!response.ok) throw new AppError('The email service could not accept the message. Please try again.', 502);
  let result;
  try { result = await response.json(); }
  catch { throw new AppError('The email service returned an invalid response. Please try again.', 502); }
  if (typeof result?.id !== 'string' || !result.id) {
    throw new AppError('The email service did not confirm the message. Please try again.', 502);
  }
}
