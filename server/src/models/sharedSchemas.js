import mongoose from 'mongoose';
import { MAJORS, MIN_SEMESTER, MAX_SEMESTER } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Array validator that rejects entries sharing the same key.
export function uniqueBy(keyOf, message) {
  return {
    validator: (items) => new Set(items.map(keyOf)).size === items.length,
    message,
  };
}

export const nonEmpty = (message) => ({ validator: (items) => items.length > 0, message });

// A major/semester pair, e.g. { major: 'CS', semester: 5 }.
export const majorSemesterSchema = new mongoose.Schema(
  {
    major: { type: String, enum: MAJORS, required: true },
    semester: { type: Number, min: MIN_SEMESTER, max: MAX_SEMESTER, required: true },
  },
  { _id: false }
);

// One course in a schedule or template. Slot IDs are _ids of CourseOffering.slots
// subdocuments; a slot is only set when the course has hours of that type.
export const scheduleEntrySchema = new mongoose.Schema(
  {
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    lectureSlot: { type: ObjectId },
    tutorialSlot: { type: ObjectId },
    labSlot: { type: ObjectId },
    // Set when the course was added through an extra-hours request (#60, #83), so a reversal
    // (#102) can revoke exactly those entries. Absent for ordinary courses.
    extraHoursRequest: { type: ObjectId, ref: 'ExtraHoursRequest' },
  },
  { _id: false }
);

// Polymorphic link to whatever caused a record (Sprint 2 requests, payments, ...).
export const relatedRefSchema = new mongoose.Schema(
  {
    kind: { type: String, required: true },
    item: { type: ObjectId, required: true },
  },
  { _id: false }
);
