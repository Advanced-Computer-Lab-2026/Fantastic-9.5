import mongoose from 'mongoose';
import { TERM_SEASONS } from '../constants/academicRules.js';

const academicTermSchema = new mongoose.Schema(
  {
    // e.g. '2025/2026'
    academicYear: { type: String, required: true, trim: true, match: /^\d{4}\/\d{4}$/ },
    season: { type: String, enum: TERM_SEASONS, required: true },
    termStartDate: { type: Date, required: true },
    termEndDate: { type: Date, required: true },
    teachingStartDate: { type: Date, required: true },
    teachingEndDate: { type: Date, required: true },
    advisingDeadline: { type: Date, required: true },
    swapDeadline: { type: Date, required: true },
  },
  { timestamps: true }
);

academicTermSchema.index({ academicYear: 1, season: 1 }, { unique: true });

// Runs on create() and save(). Services must update terms through save(), not
// findOneAndUpdate, so these checks are not skipped.
academicTermSchema.pre('validate', function () {
  const [firstYear, secondYear] = (this.academicYear ?? '').split('/').map(Number);
  if (secondYear !== firstYear + 1) {
    this.invalidate('academicYear', 'Academic year must be two consecutive years, e.g. 2025/2026');
  }
  if (this.termEndDate <= this.termStartDate) {
    this.invalidate('termEndDate', 'Term end must be after term start');
  }
  if (this.teachingEndDate <= this.teachingStartDate) {
    this.invalidate('teachingEndDate', 'Teaching end must be after teaching start');
  }
  if (this.teachingStartDate < this.termStartDate || this.teachingEndDate > this.termEndDate) {
    this.invalidate('teachingStartDate', 'Teaching dates must fall within the term');
  }
  for (const deadline of ['advisingDeadline', 'swapDeadline']) {
    if (this[deadline] > this.termEndDate) {
      this.invalidate(deadline, 'Deadline cannot be after the term ends');
    }
  }
});

export const AcademicTerm = mongoose.model('AcademicTerm', academicTermSchema);
