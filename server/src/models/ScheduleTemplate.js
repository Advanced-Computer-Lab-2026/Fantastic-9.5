import mongoose from 'mongoose';
import { MAJORS, MIN_SEMESTER, MAX_SEMESTER } from '../constants/academicRules.js';
import { scheduleEntrySchema, uniqueBy } from './sharedSchemas.js';

// Standard schedule for one normal-student group (#28, #29). The course-code set
// used for swap matching (#34) is derived from entries, not stored.
const scheduleTemplateSchema = new mongoose.Schema(
  {
    term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true },
    major: { type: String, enum: MAJORS, required: true },
    semester: { type: Number, min: MIN_SEMESTER, max: MAX_SEMESTER, required: true },
    groupNumber: { type: Number, min: 1, required: true },
    isPublished: { type: Boolean, default: false },
    entries: {
      type: [scheduleEntrySchema],
      validate: uniqueBy((e) => String(e.offering), 'A course can appear only once in a template'),
    },
  },
  { timestamps: true }
);

scheduleTemplateSchema.index({ term: 1, major: 1, semester: 1, groupNumber: 1 }, { unique: true });

export const ScheduleTemplate = mongoose.model('ScheduleTemplate', scheduleTemplateSchema);
