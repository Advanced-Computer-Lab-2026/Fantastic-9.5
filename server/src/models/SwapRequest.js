import mongoose from 'mongoose';
import { SWAP_REQUEST_STATUSES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// A normal student's whole-schedule swap request (#35). At most one 'open' request per
// student — the partial unique index plus the service check guard that; 'open' requests
// are the only active ones and the other statuses are history (never hard-deleted).
// desiredGroupNumbers are the eligible destination group numbers chosen at submission;
// they are revalidated against the #34 eligible groups when matching completes.
// currentGroupNumber snapshots the student's group at submission time.
const swapRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    currentGroupNumber: { type: Number, min: 1, default: null },
    desiredGroupNumbers: {
      type: [Number],
      min: 1,
      validate: {
        validator: (groupNumbers) => Array.isArray(groupNumbers) && groupNumbers.length >= 1,
        message: 'Select at least one eligible desired group.',
      },
    },
    // Set on completion (#37): the student who completed the swap and the group the requester moved
    // into (the completing student's group before the exchange), so #38 can show completed-swap
    // group details. Never exposed to the partner (#36).
    completedWith: { type: ObjectId, ref: 'User' },
    newGroupNumber: { type: Number, min: 1 },
    status: { type: String, enum: SWAP_REQUEST_STATUSES, default: 'open' },
    statusChangedAt: { type: Date, default: null },
    statusChangedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

swapRequestSchema.index({ student: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });
swapRequestSchema.index({ term: 1, status: 1 });

export const SwapRequest = mongoose.model('SwapRequest', swapRequestSchema);
