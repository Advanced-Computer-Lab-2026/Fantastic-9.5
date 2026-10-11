import mongoose from 'mongoose';
import { COURSE_TYPES, TERM_SEASONS } from '../constants/academicRules.js';
import { majorSemesterSchema, nonEmpty, uniqueBy } from './sharedSchemas.js';

const courseSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    creditHours: { type: Number, required: true, min: 1, max: 8, validate: Number.isInteger },
    type: { type: String, enum: COURSE_TYPES, required: true },
    // Where the course sits in each major's curriculum. One course can appear in
    // several majors at different semesters (DMET 502: DMET sem 5, CS sem 7), so
    // this replaces separate majors[] and recommendedSemester fields.
    curriculum: {
      type: [majorSemesterSchema],
      validate: [
        nonEmpty('A course must belong to at least one major'),
        uniqueBy((c) => c.major, 'A course can appear only once per major'),
      ],
    },
    offeringSeasons: {
      type: [{ type: String, enum: TERM_SEASONS }],
      validate: [
        nonEmpty('A course must have at least one offering season'),
        uniqueBy((s) => s, 'Duplicate offering season'),
      ],
    },
    prerequisites: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],
      validate: [
        uniqueBy(String, 'Duplicate prerequisite'),
        {
          validator: function (ids) {
            return !ids.some((id) => id.equals(this._id));
          },
          message: 'A course cannot be its own prerequisite',
        },
      ],
    },
    // Contact hours from the curriculum sheet (2 hours = 1 session).
    // Language courses (English/German) list only a total, so these stay 0.
    lectureHours: { type: Number, min: 0, default: 0 },
    tutorialHours: { type: Number, min: 0, default: 0 },
    labHours: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

courseSchema.pre('validate', function () {
  const contactHours = this.lectureHours + this.tutorialHours + this.labHours;
  if (contactHours > 0 && contactHours !== this.creditHours) {
    this.invalidate('creditHours', 'Credit hours must equal lecture + tutorial + lab hours');
  }
});

export const Course = mongoose.model('Course', courseSchema);
