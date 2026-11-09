import mongoose from 'mongoose';

export const RECEIVED_EMAIL_KINDS = ['password_reset_otp', 'probation_warning', 'other'];

// Copy of an email sent to an address, readable on the dev #mailbox page. Used for
// #2 password-reset OTPs and #118 probation warnings outside production, where no
// real inbox is involved.
// MongoDB deletes the document once expiresAt passes (TTL index).
const receivedEmailSchema = new mongoose.Schema(
  {
    toEmail: { type: String, required: true, trim: true, lowercase: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    kind: { type: String, enum: RECEIVED_EMAIL_KINDS, default: 'other' },
    subject: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

receivedEmailSchema.index({ toEmail: 1, createdAt: -1 });

export const ReceivedEmail = mongoose.model('ReceivedEmail', receivedEmailSchema);
