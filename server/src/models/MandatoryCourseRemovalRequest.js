import mongoose from 'mongoose';
import { MANDATORY_REMOVAL_REASON_CATEGORIES, MANDATORY_REMOVAL_REASON_TYPES, REQUEST_DECISIONS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// An Advisor's request (#64) to drop a course from a student's mandatory list. Status is derived:
// no decision = pending. An approved request is what removes the course from the mandatory list
// (#69), which is otherwise derived from CourseRecord (#61), so nothing else is stored.
const mandatoryCourseRemovalRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    course: { type: ObjectId, ref: 'Course', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    reasonCategory: { type: String, enum: MANDATORY_REMOVAL_REASON_CATEGORIES, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    reasonType: { type: String, enum: MANDATORY_REMOVAL_REASON_TYPES, default: null },
    conflictingCourse: { type: ObjectId, ref: 'Course', default: null },
    // Restricted pairs are not enumerated in the supplied requirements; the Coordinator
    // verifies the named pair against university policy rather than an invented list.
    restrictedPairVerifiedBy: { type: ObjectId, ref: 'User', default: null },
    decision: { type: String, enum: REQUEST_DECISIONS, default: null },
    decisionNote: { type: String, trim: true, maxlength: 1000, default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

mandatoryCourseRemovalRequestSchema.pre('validate', function () {
  if (this.decision && (!this.decidedBy || !this.decidedAt)) {
    this.invalidate('decision', 'A decision must record who decided and when');
  }
  if (this.decision === 'rejected' && !this.decisionNote) {
    this.invalidate('decisionNote', 'A response note is required when rejecting a request (#69)');
  }
});

// One undecided request per student and course
mandatoryCourseRemovalRequestSchema.index(
  { student: 1, course: 1 },
  { unique: true, partialFilterExpression: { decision: { $type: 'null' } } }
);
mandatoryCourseRemovalRequestSchema.index({ requestedBy: 1, createdAt: -1 });
mandatoryCourseRemovalRequestSchema.index({ decision: 1, createdAt: -1 });

export const MandatoryCourseRemovalRequest = mongoose.model('MandatoryCourseRemovalRequest', mandatoryCourseRemovalRequestSchema);
