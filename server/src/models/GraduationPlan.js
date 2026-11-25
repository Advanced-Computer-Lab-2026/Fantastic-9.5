import mongoose from 'mongoose';
import { TERM_SEASONS } from '../constants/academicRules.js';
import { nonEmpty, uniqueBy } from './sharedSchemas.js';

const { ObjectId } = mongoose.Schema.Types;
const decisionSchema = new mongoose.Schema({
  decision: { type: String, enum: ['accepted', 'rejected'], required: true },
  note: { type: String, required: true, trim: true, maxlength: 1000 },
  decidedBy: { type: ObjectId, ref: 'User', required: true },
  decidedAt: { type: Date, required: true },
}, { _id: false });

// One upcoming term of a plan. Terms are identified by academic year and season rather than an
// AcademicTerm ref, because future terms usually do not exist as AcademicTerm documents yet.
const plannedTermSchema = new mongoose.Schema(
  {
    academicYear: { type: String, required: true, trim: true, match: /^\d{4}\/\d{4}$/ },
    season: { type: String, enum: TERM_SEASONS, required: true },
    courses: {
      type: [{ type: ObjectId, ref: 'Course' }],
      validate: [nonEmpty('A planned term needs at least one course'), uniqueBy(String, 'Duplicate course in a term')],
    },
    // The Advisor locked this stop on the planner: "Suggest plan" never moves its courses.
    locked: { type: Boolean, default: false },
  },
  { _id: false }
);

// An Advisor's graduation plan for an advising student (#103–#107). The rules (every remaining
// course placed, offering seasons, prerequisite order, credit-hour limits) are checked in
// graduationPlan.service.js. Status is derived: submittedAt null = private draft of createdBy.
const graduationPlanSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    terms: {
      type: [plannedTermSchema],
      validate: uniqueBy((term) => `${term.academicYear}:${term.season}`, 'Each term can appear only once in a plan'),
    },
    // Set when an approved exit exam replaces the one failed course left out of the plan.
    exitExamRequest: { type: ObjectId, ref: 'ExitExamRequest', default: null },
    submittedAt: { type: Date, default: null },
    decision: { type: String, enum: ['accepted', 'rejected'], default: null },
    decisionNote: { type: String, trim: true, maxlength: 1000, default: null },
    decidedBy: { type: ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionHistory: { type: [decisionSchema], default: [] },
  },
  { timestamps: true }
);

graduationPlanSchema.pre('validate', function () {
  if (this.decision && (!this.decisionNote || !this.decidedBy || !this.decidedAt)) {
    this.invalidate('decision', 'A graduation-plan decision must record a note, Coordinator and time');
  }
});

// One unsubmitted plan per Advisor and student; submitted plans are kept as history.
graduationPlanSchema.index(
  { student: 1, createdBy: 1 },
  { unique: true, partialFilterExpression: { submittedAt: { $type: 'null' } } }
);

export const GraduationPlan = mongoose.model('GraduationPlan', graduationPlanSchema);
