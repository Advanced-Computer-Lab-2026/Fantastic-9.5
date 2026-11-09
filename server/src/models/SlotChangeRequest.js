import mongoose from 'mongoose';
import { SLOT_CHANGE_STATUSES, SLOT_TYPES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// An advising student's request to change one assigned slot of a Ready-for-Review schedule (#40).
// Like SwapRequest, status is stored and changed only with a status-conditioned update so exactly
// one actor resolves it; the other statuses stay as history. `advisor` snapshots the assigned
// advisor at submission, for the advisor filter (#45), because reassignment keeps history (#14).
// currentSlot / replacementSlot are _ids of CourseOffering.slots subdocuments.
const slotChangeRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    advisor: { type: ObjectId, ref: 'User', default: null },
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    slotType: { type: String, enum: SLOT_TYPES, required: true },
    currentSlot: { type: ObjectId, required: true },
    preferenceNote: { type: String, trim: true, maxlength: 500, default: null },
    status: { type: String, enum: SLOT_CHANGE_STATUSES, default: 'pending' },
    // Set on approval: the exact slot the student is moved to (#41, #48)
    replacementSlot: {
      type: ObjectId,
      default: null,
      validate: {
        validator: function (slot) {
          return this.status !== 'approved' || slot != null;
        },
        message: 'An approved slot-change request must name its replacement slot',
      },
    },
    responseNote: { type: String, trim: true, maxlength: 500, default: null },
    respondedBy: { type: ObjectId, ref: 'User', default: null },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

slotChangeRequestSchema.pre('validate', function () {
  if (this.replacementSlot && this.currentSlot && String(this.replacementSlot) === String(this.currentSlot)) {
    this.invalidate('replacementSlot', 'The replacement slot must differ from the current slot');
  }
  if (['approved', 'rejected'].includes(this.status) && !this.respondedBy) {
    this.invalidate('respondedBy', 'A staff member must be recorded when a request is approved or rejected');
  }
});

// One pending request per student, course and component
slotChangeRequestSchema.index(
  { student: 1, offering: 1, slotType: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
slotChangeRequestSchema.index({ advisor: 1, status: 1, createdAt: -1 });
slotChangeRequestSchema.index({ status: 1, createdAt: -1 });

export const SlotChangeRequest = mongoose.model('SlotChangeRequest', slotChangeRequestSchema);
