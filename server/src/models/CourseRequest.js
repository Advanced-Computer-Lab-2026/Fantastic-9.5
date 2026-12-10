import mongoose from 'mongoose';
import { COURSE_REQUEST_OUTCOMES, COURSE_REQUEST_STATUSES, SLOT_TYPES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// An advising student's request that their Advisor add one lecture, tutorial or lab group of a course
// that is not in their schedule yet. Status changes only through a status-conditioned update, so exactly
// one actor resolves it. On approval `outcome` says whether the student was enrolled in the group or,
// because it was full, placed on its waitlist (`waitlistEntry`), where Coordinator seating can reach them.
// `advisor` snapshots the assigned Advisor at submission.
const courseRequestSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    advisor: { type: ObjectId, ref: 'User', default: null },
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    slotType: { type: String, enum: SLOT_TYPES, required: true },
    // _id of the CourseOffering.slots subdocument requested
    slot: { type: ObjectId, required: true },
    note: { type: String, trim: true, maxlength: 500, default: null },
    status: { type: String, enum: COURSE_REQUEST_STATUSES, default: 'pending' },
    outcome: { type: String, enum: [...COURSE_REQUEST_OUTCOMES, null], default: null },
    waitlistEntry: { type: ObjectId, ref: 'WaitlistEntry', default: null },
    responseNote: { type: String, trim: true, maxlength: 500, default: null },
    respondedBy: { type: ObjectId, ref: 'User', default: null },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One pending request per student and course offering.
courseRequestSchema.index(
  { student: 1, offering: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
courseRequestSchema.index({ student: 1, status: 1, createdAt: 1 });
courseRequestSchema.index({ advisor: 1, status: 1, createdAt: -1 });

export const CourseRequest = mongoose.model('CourseRequest', courseRequestSchema);
