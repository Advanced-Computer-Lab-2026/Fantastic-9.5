import mongoose from 'mongoose';
import { PREFERENCE_KINDS, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

const DAY_KINDS = ['preferredDay', 'avoidedDay', 'dayOff'];
const TIME_RANGE_KINDS = ['preferredTimeRange', 'avoidedTimeRange'];

function requiredFor(kinds) {
  return function () {
    return kinds.includes(this.kind);
  };
}

// Which fields apply depends on kind: day kinds use `day`, time-range kinds use
// startMinute/endMinute, preferredGroup uses course + groupNumber.
const preferenceItemSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: PREFERENCE_KINDS, required: true },
    day: { type: String, enum: WEEK_DAYS, required: requiredFor(DAY_KINDS) },
    startMinute: { type: Number, min: 0, max: MINUTES_PER_DAY, required: requiredFor(TIME_RANGE_KINDS) },
    endMinute: { type: Number, min: 0, max: MINUTES_PER_DAY, required: requiredFor(TIME_RANGE_KINDS) },
    course: { type: ObjectId, ref: 'Course', required: requiredFor(['preferredGroup']) },
    groupNumber: { type: Number, min: 1, required: requiredFor(['preferredGroup']) },
  },
  { _id: false }
);

// One document per student per term (#57, #58). Items are stored in priority
// order: index 0 is the highest priority, so no separate priority field is kept.
// Services must reject updates after term.advisingDeadline.
const schedulingPreferenceSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    items: [preferenceItemSchema],
    note: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

schedulingPreferenceSchema.index({ student: 1, term: 1 }, { unique: true });

export const SchedulingPreference = mongoose.model('SchedulingPreference', schedulingPreferenceSchema);
