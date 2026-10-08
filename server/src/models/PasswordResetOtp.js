import mongoose from 'mongoose';

// One-time password for #2. Store only a bcrypt hash of the OTP. MongoDB deletes
// the document once expiresAt passes (TTL index). Services delete a user's older
// OTPs before issuing a new one.
const passwordResetOtpSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    otpHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true, expires: 0 },
    attempts: { type: Number, default: 0, min: 0 },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const PasswordResetOtp = mongoose.model('PasswordResetOtp', passwordResetOtpSchema);
