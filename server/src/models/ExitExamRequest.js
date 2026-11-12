import mongoose from 'mongoose';
import { EXIT_EXAM_DECISIONS, EXIT_EXAM_REASONS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// An Advisor's request (#108) to replace a student's single remaining failed course with an exit
// exam. Status is derived: no decision = pending. An approved request lets a graduation plan
// (#103, #107) leave that one failed course unassigned.
const exitExamRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    course: { type: ObjectId, ref: 'Course', required: true },
    reasonType: { type: String, enum: EXIT_EXAM_REASONS, default: 'other' },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: EXIT_EXAM_DECISIONS, default: null },
    responseNote: { type: String, trim: true, maxlength: 1000, default: null },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

exitExamRequestSchema.pre('validate', function () {
  if (this.decision && (!this.decidedBy || !this.decidedAt)) {
    this.invalidate('decision', 'A decision must record who decided and when');
  }
  if (this.decision && !this.responseNote) {
    this.invalidate('responseNote', 'A response note is required with the decision');
  }
});

exitExamRequestSchema.index({ student: 1, course: 1, decision: 1 });
// At most one pending request per student and course, even under concurrent submissions.
exitExamRequestSchema.index(
  { student: 1, course: 1 },
  { unique: true, partialFilterExpression: { decision: { $type: 'null' } } }
);

export const ExitExamRequest = mongoose.model('ExitExamRequest', exitExamRequestSchema);
