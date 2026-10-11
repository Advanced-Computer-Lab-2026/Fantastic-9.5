import { MAILBOX_COOKIE } from '../config/mailboxSession.js';
import { verifyMailboxToken } from '../services/session.service.js';
import { isDevMailboxEnabled } from '../services/devMailbox.service.js';
import { MAX_ANSWER_LENGTH } from '../constants/mailboxSecurity.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../utils/errors.js';

// Every dev-mailbox route is hidden in production.
export function requireDevMailbox(req, res, next) {
  if (!isDevMailboxEnabled()) throw new NotFoundError('The development mailbox is not available.');
  next();
}

// Sets req.mailbox = { email } from the mailbox cookie (set after the security question).
export function requireMailboxSession(req, res, next) {
  const token = req.cookies?.[MAILBOX_COOKIE];
  if (!token) throw new UnauthorizedError('Unlock the mailbox with your security question.');
  req.mailbox = { email: verifyMailboxToken(token) };
  next();
}

function readEmail(source) {
  const email = typeof source?.email === 'string' ? source.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) throw new BadRequestError('Enter your GUC email address.');
  return email;
}

function readAnswer(body) {
  const answer = typeof body?.answer === 'string' ? body.answer.trim() : '';
  if (!answer || answer.length > MAX_ANSWER_LENGTH) {
    throw new BadRequestError(`Enter an answer of up to ${MAX_ANSWER_LENGTH} characters.`);
  }
  return answer;
}

// Validated, trimmed values are put on req.valid so req.body never reaches a query.
export function validateAccessQuery(req, res, next) {
  req.valid = { email: readEmail(req.query) };
  next();
}

export function validateUnlockBody(req, res, next) {
  req.valid = { email: readEmail(req.body), answer: readAnswer(req.body) };
  next();
}
