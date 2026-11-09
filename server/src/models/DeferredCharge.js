import mongoose from 'mongoose';
import { DEFERRED_CHARGE_STATUSES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Extra-hours amount added to the student's next university installment instead of being paid now
// (#92). The university's installment system is not modelled, so the installment is a label plus
// due date. An unpaid charge is cancelled, never deleted (#102); the amount is never also charged
// to the wallet or gateway. Money is integer piastres.
const deferredChargeSchema = new mongoose.Schema(
  {
    request: { type: ObjectId, ref: 'ExtraHoursRequest', required: true },
    student: { type: ObjectId, ref: 'User', required: true },
    amount: { type: Number, min: 1, required: true, validate: Number.isInteger },
    installment: {
      label: { type: String, required: true, trim: true },
      dueDate: { type: Date, required: true },
    },
    // Reference shown on the deferred-payment confirmation (#94, #99)
    reference: { type: String, required: true, trim: true, unique: true },
    status: { type: String, enum: DEFERRED_CHARGE_STATUSES, default: 'outstanding' },
    confirmedAt: { type: Date, required: true },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deferredChargeSchema.pre('validate', function () {
  if (this.status === 'cancelled' && !this.cancelledAt) {
    this.invalidate('cancelledAt', 'A cancelled charge must record when it was cancelled');
  }
});

// A request has at most one live deferred charge
deferredChargeSchema.index({ request: 1 }, { unique: true, partialFilterExpression: { status: 'outstanding' } });
deferredChargeSchema.index({ student: 1, createdAt: -1 });

export const DeferredCharge = mongoose.model('DeferredCharge', deferredChargeSchema);
