import { SESSION_COOKIE } from '../config/session.js';
import { ROLES } from '../constants/academicRules.js';
import { verifySessionToken, findActiveUser } from '../services/session.service.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

// Reads the session cookie and sets req.user = { id, role, email, fullName }.
// Never trust a user id or role from the request body; use req.user instead.
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new UnauthorizedError();

  const { sub } = verifySessionToken(token);
  const user = await findActiveUser(sub);
  req.user = { id: String(user._id), role: user.role, email: user.email, fullName: user.fullName };
  next();
}

// Use after requireAuth: requireRole('admin', 'coordinator').
// `student` covers Normal and Advising students; check StudentProfile.studentType in
// the service when a requirement is for only one of them. Ownership checks ("only my
// own profile") also belong in the service.
export function requireRole(...roles) {
  const unknown = roles.filter((role) => !ROLES.includes(role));
  if (unknown.length) throw new Error(`requireRole: unknown role(s): ${unknown.join(', ')}`);

  return (req, res, next) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
}
