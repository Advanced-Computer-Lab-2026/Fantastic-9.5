import mongoose from 'mongoose';
import { SLOT_TYPES, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';
import { majorSemesterSchema, nonEmpty, uniqueBy } from './sharedSchemas.js';

const { ObjectId } = mongoose.Schema.Types;
const virtualsOptions = { toJSON: { virtuals: true }, toObject: { virtuals: true } };

// One weekly meeting of a slot. Times are minutes from midnight (e.g. 8:15 → 495).
const sessionSchema = new mongoose.Schema(
  {
    day: { type: String, enum: WEEK_DAYS, required: true },
    startMinute: { type: Number, min: 0, max: MINUTES_PER_DAY, required: true },
    endMinute: {
      type: Number,
      min: 0,
      max: MINUTES_PER_DAY,
      required: true,
      validate: {
        validator: function (end) {
          return end > this.startMinute;
        },
        message: 'Session end time must be after its start time',
      },
    },
    room: { type: String, required: true, trim: true },
  },
  { _id: false }
);

// A lecture, tutorial or lab group. Students are assigned to a slot and attend all
// of its sessions, so capacity is tracked here rather than per session.
// Seats change only through an atomic update filtered on assignedCount < capacity
// ($inc skips schema validators).
const slotSchema = new mongoose.Schema(
  {
    type: { type: String, enum: SLOT_TYPES, required: true },
    groupNumber: { type: Number, min: 1, required: true },
    sessions: {
      type: [sessionSchema],
      validate: nonEmpty('A slot needs at least one session'),
    },
    capacity: { type: Number, min: 1, required: true },
    assignedCount: {
      type: Number,
      min: 0,
      default: 0,
      validate: {
        validator: function (count) {
          return count <= this.capacity;
        },
        message: 'Capacity cannot be lower than the number of assigned students',
      },
    },
  },
  virtualsOptions
);

slotSchema.virtual('remainingCapacity').get(function () {
  return this.capacity - this.assignedCount;
});

const courseOfferingSchema = new mongoose.Schema(
  {
    course: { type: ObjectId, ref: 'Course', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    // Instructors are not system users, so they are stored by name
    instructors: [{ type: String, trim: true }],
    eligibleGroups: {
      type: [majorSemesterSchema],
      validate: [
        nonEmpty('An offering must be eligible for at least one major/semester group'),
        uniqueBy((g) => `${g.major}-${g.semester}`, 'Duplicate major/semester group'),
      ],
    },
    isPublished: { type: Boolean, default: false },
    slots: {
      type: [slotSchema],
      validate: uniqueBy((s) => `${s.type}-${s.groupNumber}`, 'Duplicate slot type and group number'),
    },
  },
  { timestamps: true, ...virtualsOptions }
);

courseOfferingSchema.index({ course: 1, term: 1 }, { unique: true });
courseOfferingSchema.index({ term: 1, isPublished: 1 });

export const CourseOffering = mongoose.model('CourseOffering', courseOfferingSchema);
