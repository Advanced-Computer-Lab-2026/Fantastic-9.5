import mongoose from 'mongoose';
import { TRANSCRIPT_SITTINGS, COURSE_RECORD_STATUSES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// One attempt at a course, for academic history and transcripts (#54, #55, #61).
// Uses academicYear + sitting instead of an AcademicTerm ref because past terms and
// makeup sittings don't exist as AcademicTerm documents.
// Remaining courses and completed hours are derived from these records.
const courseRecordSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    course: { type: ObjectId, ref: 'Course', required: true },
    academicYear: { type: String, required: true, trim: true, match: /^\d{4}\/\d{4}$/ },
    sitting: { type: String, enum: TRANSCRIPT_SITTINGS, required: true },
    status: { type: String, enum: COURSE_RECORD_STATUSES, required: true },
    grade: {
      type: String,
      trim: true,
      required: function () {
        return this.status === 'passed' || this.status === 'failed';
      },
    },
  },
  { timestamps: true }
);

courseRecordSchema.index({ student: 1, academicYear: 1, sitting: 1 });
courseRecordSchema.index({ student: 1, course: 1, academicYear: 1, sitting: 1 }, { unique: true });

export const CourseRecord = mongoose.model('CourseRecord', courseRecordSchema);
