import mongoose from 'mongoose';
import { EXIT_EXAM_DECISIONS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// An Advisor's request (#108) to replace a student's single remaining failed course with an exit
// exam. Status is derived: no decision = pending. An approved request lets a graduation plan
// (#103, #107) leave that one failed course unassigned.
const exitExamRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    course: { type: ObjectId, ref: 'Course', required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: EXIT_EXAM_DECISIONS, default: null },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

exitExamRequestSchema.index({ student: 1, course: 1, decision: 1 });

export const ExitExamRequest = mongoose.model('ExitExamRequest', exitExamRequestSchema);
