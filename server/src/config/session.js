// Session cookie settings, shared by login, logout and the auth middleware so the
// cookie is always set, read and cleared the same way. The JWT lives only in this
// httpOnly cookie, never in localStorage (AGENTS.md rule 6).
export const SESSION_COOKIE = 'session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_TTL_SECONDS * 1000,
};

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions);
}

export function clearSessionCookie(res) {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions;
  res.clearCookie(SESSION_COOKIE, options);
}
