import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// Advisor history (#14). Reassigning ends the open record (sets endedAt) and creates
// a new one, in the same transaction that updates StudentProfile.currentAdvisor.
const advisorAssignmentSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    advisor: { type: ObjectId, ref: 'User', required: true },
    assignedBy: { type: ObjectId, ref: 'User', required: true },
    endedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'assignedAt', updatedAt: false } }
);

advisorAssignmentSchema.index({ student: 1, endedAt: 1 });

export const AdvisorAssignment = mongoose.model('AdvisorAssignment', advisorAssignmentSchema);
