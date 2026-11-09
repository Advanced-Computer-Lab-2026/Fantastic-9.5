import mongoose from 'mongoose';
import { BACHELOR_PROJECT_SEASONS } from '../constants/academicRules.js';
import { scheduleEntrySchema, uniqueBy } from './sharedSchemas.js';

const { ObjectId } = mongoose.Schema.Types;

// A student's schedule for one term. Entries are copied from the template for
// normal students (so later swaps/slot changes stay per-student) or built by an
// Advisor for advising students.
//
// Status is never stored (AGENTS.md). Services derive it from the action fields:
// processedAt → processed, readyForReviewAt → ready for student review,
// otherwise draft. A missing Schedule means "not started".
const scheduleSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    // Set when built from a standard group template; null for advisor-built schedules
    template: { type: ObjectId, ref: 'ScheduleTemplate', default: null },
    entries: {
      type: [scheduleEntrySchema],
      validate: uniqueBy((e) => String(e.offering), 'A course can appear only once in a schedule'),
    },
    // Bachelor project added by an Advisor or Coordinator (#60); absent when the student has none.
    // Its extra courses are entries with extraHoursRequest set.
    bachelorProject: {
      type: new mongoose.Schema(
        {
          season: { type: String, enum: BACHELOR_PROJECT_SEASONS, required: true },
          addedBy: { type: ObjectId, ref: 'User', required: true },
        },
        { _id: false, timestamps: { createdAt: 'addedAt', updatedAt: false } }
      ),
    },
    readyForReviewAt: { type: Date, default: null },
    readyForReviewBy: { type: ObjectId, ref: 'User', default: null },
    processedAt: { type: Date, default: null },
    processedBy: { type: ObjectId, ref: 'User', default: null },
    lastUpdatedBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

scheduleSchema.index({ student: 1, term: 1 }, { unique: true });
// #34 swap matching and #30 reassignment look up schedules by template
scheduleSchema.index({ template: 1 });

export const Schedule = mongoose.model('Schedule', scheduleSchema);
