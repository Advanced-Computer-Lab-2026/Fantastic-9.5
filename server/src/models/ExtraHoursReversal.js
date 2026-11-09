import mongoose from 'mongoose';
import { REVERSAL_KINDS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Append-only reversal history (#102): a paid amount refunded to the wallet, or an unpaid deferred
// charge removed from the next installment (no wallet credit). Never update or delete; the unique
// partial indexes make a second refund or cancellation of the same record impossible.
const extraHoursReversalSchema = new mongoose.Schema(
  {
    request: { type: ObjectId, ref: 'ExtraHoursRequest', required: true },
    student: { type: ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: REVERSAL_KINDS, required: true },
    payment: { type: ObjectId, ref: 'ExtraHoursPayment' },
    deferredCharge: { type: ObjectId, ref: 'DeferredCharge' },
    // The wallet credit of a refund
    walletTransaction: { type: ObjectId, ref: 'WalletTransaction' },
    amount: { type: Number, min: 1, required: true, validate: Number.isInteger },
    performedBy: { type: ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

extraHoursReversalSchema.pre('validate', function () {
  if (this.kind === 'refund' && (!this.payment || !this.walletTransaction || this.deferredCharge)) {
    this.invalidate('kind', 'A refund reverses one payment and is credited to the wallet');
  }
  if (this.kind === 'deferredCancellation' && (!this.deferredCharge || this.payment || this.walletTransaction)) {
    this.invalidate('kind', 'Cancelling a deferred charge reverses that charge and does not credit the wallet');
  }
});

extraHoursReversalSchema.index({ payment: 1 }, { unique: true, partialFilterExpression: { payment: { $type: 'objectId' } } });
extraHoursReversalSchema.index({ deferredCharge: 1 }, { unique: true, partialFilterExpression: { deferredCharge: { $type: 'objectId' } } });
extraHoursReversalSchema.index({ request: 1 });

export const ExtraHoursReversal = mongoose.model('ExtraHoursReversal', extraHoursReversalSchema);
