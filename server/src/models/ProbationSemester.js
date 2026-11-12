import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// One record per (student, academic term) confirming a semester in which an advising
// student was on academic probation (#118). This register is the only probation
// history — StudentProfile.academicStanding is state without history. It is also the
// idempotency key: re-running the evaluation never warns twice for the same semester,
// and a semester without probation leaves a gap that resets the consecutive count.
const probationSemesterSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    // Set on the second consecutive probation semester when its warning email is
    // processed. The pair is (previous term, this term); a later record never
    // triggers a second warning while the student stays on probation.
    warnedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

probationSemesterSchema.index({ student: 1, term: 1 }, { unique: true });

export const ProbationSemester = mongoose.model('ProbationSemester', probationSemesterSchema);
