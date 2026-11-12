import mongoose from 'mongoose';
import { EXTRA_HOUR_KINDS, EXTRA_HOURS_SETTLEMENT_OPTIONS, REQUEST_DECISIONS } from '../constants/academicRules.js';
import { nonEmpty, uniqueBy } from './sharedSchemas.js';

const { ObjectId } = mongoose.Schema.Types;
const integer = { validator: Number.isInteger, message: '{PATH} must be a whole number' };

// One requested course. Prices are snapshotted so an old request keeps its approved cost if the
// price list changes. Money is integer piastres.
const extraHoursItemSchema = new mongoose.Schema(
  {
    course: { type: ObjectId, ref: 'Course', required: true },
    hours: { type: Number, min: 1, required: true, validate: integer },
    kind: { type: String, enum: EXTRA_HOUR_KINDS, required: true },
    unitPrice: { type: Number, min: 1, required: true, validate: integer },
    subtotal: { type: Number, min: 1, required: true, validate: integer },
  },
  { _id: false }
);

// An Advisor's request for extra credit hours (#83). Status is derived (Awaiting Payment Choice,
// Paid, Deferred to Next Installment, Failed, Cancelled, Refunded) from the decision, the
// settlement option, its ExtraHoursPayment / DeferredCharge documents and any ExtraHoursReversal.
// Only the facts that no other document records live here. Approval alone does not activate the
// hours: `activatedAt` is set by the service on successful payment or deferral confirmation (#91, #92),
// and cleared with `revokedAt` when a reversal revokes them (#102).
const extraHoursRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    items: {
      type: [extraHoursItemSchema],
      validate: [nonEmpty('Request at least one course'), uniqueBy((item) => String(item.course), 'A course can appear only once in a request')],
    },
    totalHours: { type: Number, min: 1, required: true, validate: integer },
    totalAmount: { type: Number, min: 1, required: true, validate: integer },
    // Result of the #83 eligibility checks when the request was made, shown to the Coordinator (#84)
    eligibility: {
      allowanceHours: { type: Number, min: 0 },
      graduatingWithinYear: { type: Boolean },
    },
    decision: { type: String, enum: REQUEST_DECISIONS, default: null },
    decisionNote: { type: String, trim: true, maxlength: 1000, default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    // Chosen by the student after approval; null = Awaiting Payment Choice (#90)
    settlementOption: { type: String, enum: EXTRA_HOURS_SETTLEMENT_OPTIONS, default: null },
    // Withdrawal is only possible before a decision (#96)
    withdrawnAt: { type: Date, default: null },
    activatedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    // Cancellation of an approved request, which makes it eligible for reversal (#102)
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: ObjectId, ref: 'User', default: null },
    cancelReason: { type: String, trim: true, maxlength: 500, default: null },
  },
  { timestamps: true }
);

extraHoursRequestSchema.pre('validate', function () {
  const items = this.items ?? [];
  if (items.some((item) => item.subtotal !== item.hours * item.unitPrice)) {
    this.invalidate('items', 'Each subtotal must equal hours times the price per hour');
  }
  if (this.totalHours !== items.reduce((sum, item) => sum + item.hours, 0)) {
    this.invalidate('totalHours', 'Total hours must equal the sum of the requested hours');
  }
  if (this.totalAmount !== items.reduce((sum, item) => sum + item.subtotal, 0)) {
    this.invalidate('totalAmount', 'Total amount must equal the sum of the subtotals');
  }
  if (this.decision && (!this.decidedBy || !this.decidedAt)) {
    this.invalidate('decision', 'A decision must record who decided and when');
  }
  if (this.decision && !this.decisionNote) {
    this.invalidate('decisionNote', 'A response note is required with the decision (#87)');
  }
  if (this.withdrawnAt && this.decision) {
    this.invalidate('withdrawnAt', 'A decided request cannot be withdrawn (#96)');
  }
  if (this.settlementOption && this.decision !== 'approved') {
    this.invalidate('settlementOption', 'Only an approved request can be settled');
  }
  if (this.activatedAt && !this.settlementOption) {
    this.invalidate('activatedAt', 'Hours are activated only after a settlement option is confirmed');
  }
  if (this.cancelledAt && (this.decision !== 'approved' || !this.cancelledBy)) {
    this.invalidate('cancelledAt', 'Only an approved request can be cancelled, and it records who cancelled it');
  }
});

// One open request per student and term: undecided and not withdrawn
extraHoursRequestSchema.index(
  { student: 1, term: 1 },
  { unique: true, partialFilterExpression: { decision: { $type: 'null' }, withdrawnAt: { $type: 'null' } } }
);
extraHoursRequestSchema.index({ requestedBy: 1, createdAt: -1 });
extraHoursRequestSchema.index({ decision: 1, settlementOption: 1, createdAt: -1 });

export const ExtraHoursRequest = mongoose.model('ExtraHoursRequest', extraHoursRequestSchema);
