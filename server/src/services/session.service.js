import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { SESSION_TTL_SECONDS } from '../config/session.js';
import { MAILBOX_SESSION_TTL_SECONDS } from '../constants/mailboxSecurity.js';
import { UnauthorizedError } from '../utils/errors.js';

function secret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return process.env.JWT_SECRET;
}

// Login (auth.service.js) calls this, then setSessionCookie(res, token).
export function signSessionToken(userId) {
  return jwt.sign({ sub: String(userId) }, secret(), { expiresIn: SESSION_TTL_SECONDS });
}

// Throws JsonWebTokenError / TokenExpiredError; the central error handler maps both to 401.
export function verifySessionToken(token) {
  return jwt.verify(token, secret());
}

// Dev mailbox token: carries the unlocked address and a purpose claim so it can never
// be used as a normal session token (those carry only `sub`).
export function signMailboxToken(email) {
  return jwt.sign({ mailbox: email, purpose: 'mailbox' }, secret(), { expiresIn: MAILBOX_SESSION_TTL_SECONDS });
}

export function verifyMailboxToken(token) {
  const payload = jwt.verify(token, secret());
  if (payload.purpose !== 'mailbox' || typeof payload.mailbox !== 'string') {
    throw new UnauthorizedError('Unlock the mailbox with your security question.');
  }
  return payload.mailbox;
}

// Loads the user behind a session and rejects deactivated accounts (#10), so a
// deactivated user is locked out immediately, not only at their next login.
export async function findActiveUser(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new UnauthorizedError('Your session is no longer valid. Please log in again.');
  }
  const user = await User.findById(id).select('fullName email role isActive');
  if (!user) throw new UnauthorizedError('Your session is no longer valid. Please log in again.');
  if (!user.isActive) throw new UnauthorizedError('Your account is deactivated. Contact an administrator.');
  return user;
}
