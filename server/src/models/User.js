import mongoose from 'mongoose';
import { ROLES, EMAIL_DOMAINS } from '../constants/academicRules.js';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    // Deactivation blocks login but keeps all history (#10)
    isActive: { type: Boolean, default: true },
    // Optional personal inbox that receives the password-reset OTP (#2) instead of the GUC
    // address, which seeded accounts do not really have. Never used to log in.
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Contact email must be a valid email address'],
    },
  },
  { timestamps: true }
);

// Students use @student.guc.edu.eg, staff use @guc.edu.eg (#1)
userSchema.pre('validate', function () {
  const domain = this.role === 'student' ? EMAIL_DOMAINS.student : EMAIL_DOMAINS.staff;
  if (this.email && !this.email.endsWith(domain)) {
    this.invalidate('email', `A ${this.role} email must end with ${domain}`);
  }
});

export const User = mongoose.model('User', userSchema);
