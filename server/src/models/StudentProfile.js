import mongoose from 'mongoose';
import {
  STUDENT_ID_PATTERN,
  STUDENT_TYPES,
  FACULTIES,
  MAJORS,
  MIN_SEMESTER,
  MAX_SEMESTER,
  ACADEMIC_STANDINGS,
  MIN_GPA,
  MAX_GPA,
  ADVISING_REASONS,
  ENROLLMENT_STATUSES,
} from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Workflow status, blocking step and completed hours are derived in services, not stored.
const studentProfileSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, unique: true },
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [STUDENT_ID_PATTERN, 'Student ID must be 1–2 digits, a dash, then 1–5 digits (e.g. 64-12345)'],
    },
    studentType: { type: String, enum: STUDENT_TYPES, required: true },
    faculty: { type: String, enum: FACULTIES, default: 'MET' },
    major: { type: String, enum: MAJORS, required: true },
    currentSemester: { type: Number, min: MIN_SEMESTER, max: MAX_SEMESTER, required: true },
    // Study group (1, 2, ...). For normal students it is the standard schedule group they
    // were assigned to (#30), so services set it together with Schedule.template.
    studyGroup: { type: Number, min: 1 },
    academicStanding: { type: String, enum: ACADEMIC_STANDINGS, default: 'good' },
    // Empty until the student has graded courses
    gpa: { type: Number, min: MIN_GPA, max: MAX_GPA },
    advisingReason: {
      type: String,
      enum: ADVISING_REASONS,
      required: function () {
        return this.studentType === 'advising';
      },
    },
    // Denormalized copy of the open AdvisorAssignment, for cheap list filters (#8, #52)
    currentAdvisor: { type: ObjectId, ref: 'User', default: null },
    enrollmentStatus: { type: String, enum: ENROLLMENT_STATUSES, default: 'active' },
  },
  { timestamps: true }
);

export const StudentProfile = mongoose.model('StudentProfile', studentProfileSchema);
