import * as authService from '../services/auth.service.js';
import { setSessionCookie, clearSessionCookie } from '../config/session.js';
import { sendSuccess } from '../utils/response.js';

// #1 Log in using GUC email and password
export async function login(req, res) {
  const { email, password } = req.body;
  const result = await authService.login(email, password);
  setSessionCookie(res, result.token);
  sendSuccess(res, { user: result.user });
}

// #3 Log out from the system
export async function logout(req, res) {
  clearSessionCookie(res);
  sendSuccess(res, { message: 'Logged out successfully' });
}

// #2 Request OTP for password reset
export async function requestPasswordReset(req, res) {
  const { email } = req.body;
  const result = await authService.requestPasswordReset(email);
  sendSuccess(res, result);
}

// #2 Reset password using OTP
export async function resetPassword(req, res) {
  const { email, otp, newPassword } = req.body;
  const result = await authService.resetPassword(email, otp, newPassword);
  sendSuccess(res, result);
}

// Check auth status & fetch user profile
export async function getMe(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  sendSuccess(res, { user });
}
