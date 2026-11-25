import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { PasswordResetOtp } from '../models/PasswordResetOtp.js';
import { sendEmail, maskEmail } from './email.service.js';
import { signSessionToken, findActiveUser } from './session.service.js';
import {
  UnauthorizedError,
  BadRequestError,
  NotFoundError,
} from '../utils/errors.js';
import { EMAIL_DOMAINS } from '../constants/academicRules.js';

const NOT_GUC_EMAIL = `Use your GUC email address, ending in ${EMAIL_DOMAINS.staff} or ${EMAIL_DOMAINS.student}.`;

// Only GUC addresses can belong to an account (#1), so anything else gets a specific message.
function normalizeGucEmail(email) {
  const normalized = String(email).trim().toLowerCase();
  if (!Object.values(EMAIL_DOMAINS).some((domain) => normalized.endsWith(domain))) {
    throw new BadRequestError(NOT_GUC_EMAIL);
  }
  return normalized;
}

// Requirement #1: Log in using GUC email and password
export async function login(email, password) {
  if (!email || !password) {
    throw new BadRequestError('Email and password are required.');
  }

  const normalizedEmail = normalizeGucEmail(email);
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account is deactivated. Contact an administrator.');
  }

  const isValidPassword = await bcrypt.compare(password, user.passwordHash);
  if (!isValidPassword) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const token = signSessionToken(user._id);

  return {
    token,
    user: await getCurrentUser(user._id),
  };
}

// Requirement #2 (Part 1): Request password reset OTP
export async function requestPasswordReset(email) {
  if (!email) {
    throw new BadRequestError('Email is required.');
  }

  const normalizedEmail = normalizeGucEmail(email);
  const user = await User.findOne({ email: normalizedEmail });

  if (!user || !user.isActive) {
    throw new NotFoundError('No active account found with that GUC email address.');
  }

  // Clear previous unused OTPs for this user
  await PasswordResetOtp.deleteMany({ user: user._id });

  // Generate 6-digit OTP code
  const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
  const otpHash = await bcrypt.hash(otpCode, 10);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  const otpDoc = await PasswordResetOtp.create({
    user: user._id,
    otpHash,
    expiresAt,
  });

  // The OTP goes to the account's own (login) email address over SMTP. If delivery
  // fails the code is discarded so the user is never left with an unreachable OTP.
  try {
    await sendEmail({
      to: user.email,
      subject: 'Your GUC password reset code',
      text: `Your one-time password is ${otpCode}. It expires in 10 minutes. If you did not request it, ignore this message.`,
    });
  } catch (error) {
    await PasswordResetOtp.deleteOne({ _id: otpDoc._id });
    throw error;
  }

  return {
    message: `OTP code sent to ${maskEmail(user.email)}.`,
  };
}

// Requirement #2 (Part 2): Reset password using OTP
export async function resetPassword(email, otp, newPassword) {
  if (!email || !otp || !newPassword) {
    throw new BadRequestError('Email, OTP code, and new password are required.');
  }

  if (newPassword.length < 6) {
    throw new BadRequestError('New password must be at least 6 characters long.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw new NotFoundError('User not found.');
  }

  const otpDoc = await PasswordResetOtp.findOne({
    user: user._id,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  }).select('+otpHash');

  if (!otpDoc) {
    throw new BadRequestError('Invalid or expired OTP. Please request a new one.');
  }

  if (otpDoc.attempts >= 5) {
    throw new BadRequestError('Maximum verification attempts exceeded. Please request a new OTP.');
  }

  const isOtpValid = await bcrypt.compare(String(otp).trim(), otpDoc.otpHash);
  if (!isOtpValid) {
    otpDoc.attempts += 1;
    await otpDoc.save();
    throw new BadRequestError('Invalid OTP code.');
  }

  // Hash new password and update user
  const newPasswordHash = await bcrypt.hash(newPassword, 10);
  user.passwordHash = newPasswordHash;
  await user.save();

  // Mark OTP as used
  otpDoc.usedAt = new Date();
  await otpDoc.save();

  return {
    message: 'Password reset successfully. You may now log in with your new password.',
  };
}

// Get profile details for authenticated user (Requirement #4 prep)
export async function getCurrentUser(userId) {
  const user = await findActiveUser(userId);
  let profile = null;

  if (user.role === 'student') {
    profile = await StudentProfile.findOne({ user: user._id }).lean();
  } else if (user.role === 'advisor') {
    profile = await AdvisorProfile.findOne({ user: user._id }).lean();
  }

  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    profile,
  };
}
