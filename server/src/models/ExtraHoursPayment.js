import mongoose from 'mongoose';
import { PAYMENT_ATTEMPT_STATUSES, PAYMENT_METHODS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// One pay-now attempt for an approved extra-hours request (#91, #93). A retry after a failed or
// cancelled attempt is a new document with the next `attempt` number. Wallet attempts point at the
// WalletTransaction that debited the wallet; gateway attempts keep only the sandbox gateway's
// reference. Card numbers, CVVs and gateway credentials are never stored. Money is integer piastres.
const extraHoursPaymentSchema = new mongoose.Schema(
  {
    request: { type: ObjectId, ref: 'ExtraHoursRequest', required: true },
    student: { type: ObjectId, ref: 'User', required: true },
    attempt: { type: Number, min: 1, required: true, validate: Number.isInteger },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    amount: { type: Number, min: 1, required: true, validate: Number.isInteger },
    status: { type: String, enum: PAYMENT_ATTEMPT_STATUSES, default: 'pending' },
    // Transaction reference shown on the receipt (#94, #99)
    reference: { type: String, trim: true, default: null },
    walletTransaction: { type: ObjectId, ref: 'WalletTransaction', default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

extraHoursPaymentSchema.pre('validate', function () {
  if (this.method === 'wallet' && this.status === 'succeeded' && !this.walletTransaction) {
    this.invalidate('walletTransaction', 'A successful wallet payment must reference its wallet transaction');
  }
  if (this.method === 'gateway' && this.walletTransaction) {
    this.invalidate('walletTransaction', 'A gateway payment does not touch the wallet');
  }
  if (this.status === 'succeeded' && !this.reference) {
    this.invalidate('reference', 'A successful payment must have a transaction reference');
  }
  if (this.status !== 'pending' && !this.completedAt) {
    this.invalidate('completedAt', 'A finished attempt must record when it finished');
  }
});

extraHoursPaymentSchema.index({ request: 1, attempt: 1 }, { unique: true });
// A request can be paid only once
extraHoursPaymentSchema.index({ request: 1 }, { unique: true, partialFilterExpression: { status: 'succeeded' } });
extraHoursPaymentSchema.index({ reference: 1 }, { unique: true, partialFilterExpression: { reference: { $type: 'string' } } });
extraHoursPaymentSchema.index({ student: 1, createdAt: -1 });

export const ExtraHoursPayment = mongoose.model('ExtraHoursPayment', extraHoursPaymentSchema);
