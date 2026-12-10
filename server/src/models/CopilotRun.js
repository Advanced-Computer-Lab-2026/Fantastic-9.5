import mongoose from 'mongoose';
import {
  COPILOT_CONSTRAINT_SOURCES, COPILOT_COURSE_ROLES, COPILOT_OPTION_IDS, COPILOT_OPTION_TAGS,
  MINUTES_PER_DAY, PREFERENCE_KINDS, ROLES, SLOT_TYPES, WEEK_DAYS,
} from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// One Schedule Copilot generation for an advising student's draft. Append-only history: the options
// are a snapshot (codes, groups, sessions) so a run stays readable after offerings change. The only
// later write records the single application (appliedOptionId/appliedAt/appliedBy). The outcome is
// derived on read (COPILOT_RUN_OUTCOMES), never stored.
const constraintSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true, maxlength: 20 },
  source: { type: String, enum: COPILOT_CONSTRAINT_SOURCES, required: true },
  // Index in the student's ranked preferences; null for constraints read from the note
  priority: { type: Number, min: 0, default: null },
  kind: { type: String, enum: PREFERENCE_KINDS, required: true },
  day: { type: String, enum: WEEK_DAYS },
  startMinute: { type: Number, min: 0, max: MINUTES_PER_DAY },
  endMinute: { type: Number, min: 0, max: MINUTES_PER_DAY },
  course: { type: ObjectId, ref: 'Course' },
  courseCode: { type: String, trim: true },
  groupNumber: { type: Number, min: 1 },
  // The words of the student's note an AI-read constraint came from
  quote: { type: String, trim: true, maxlength: 200 },
  enabled: { type: Boolean, default: true },
}, { _id: false });

const sessionSnapshotSchema = new mongoose.Schema({
  day: { type: String, enum: WEEK_DAYS, required: true },
  startMinute: { type: Number, required: true },
  endMinute: { type: Number, required: true },
  room: { type: String, default: '' },
}, { _id: false });

const groupSnapshotSchema = new mongoose.Schema({
  type: { type: String, enum: SLOT_TYPES, required: true },
  slotId: { type: ObjectId, required: true },
  groupNumber: { type: Number, required: true },
  sessions: [sessionSnapshotSchema],
}, { _id: false });

const optionCourseSchema = new mongoose.Schema({
  course: { type: ObjectId, ref: 'Course', required: true },
  offering: { type: ObjectId, ref: 'CourseOffering', required: true },
  code: { type: String, required: true },
  name: { type: String, default: '' },
  creditHours: { type: Number, min: 0, required: true },
  role: { type: String, enum: COPILOT_COURSE_ROLES, required: true },
  extraHoursRequest: { type: ObjectId, ref: 'ExtraHoursRequest', default: null },
  groups: [groupSnapshotSchema],
}, { _id: false });

const optionSummarySchema = new mongoose.Schema({
  creditHours: Number,
  daysOnCampus: Number,
  freeDays: [String],
  earliestStart: Number,
  latestEnd: Number,
  gapMinutes: Number,
  // Constraint keys
  met: [String],
  missed: [String],
  notApplicable: [String],
}, { _id: false });

const optionSchema = new mongoose.Schema({
  optionId: { type: String, enum: COPILOT_OPTION_IDS, required: true },
  tags: [{ type: String, enum: COPILOT_OPTION_TAGS }],
  score: { type: Number, required: true },
  courses: [optionCourseSchema],
  summary: optionSummarySchema,
  warnings: [String],
}, { _id: false });

const optionExplanationSchema = new mongoose.Schema({
  optionId: { type: String, enum: COPILOT_OPTION_IDS, required: true },
  summary: { type: String, maxlength: 400, default: '' },
  tradeOffs: [{ type: String, maxlength: 160 }],
}, { _id: false });

const copilotRunSchema = new mongoose.Schema({
  student: { type: ObjectId, ref: 'User', required: true },
  term: { type: ObjectId, ref: 'AcademicTerm', required: true },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  createdByRole: { type: String, enum: ROLES, required: true },
  draftVersion: { type: Number, min: 0, required: true },
  settings: { keepExistingCourses: { type: Boolean, default: true } },
  constraints: [constraintSchema],
  options: [optionSchema],
  noOptionReasons: [String],
  warnings: [String],
  search: {
    courseSetsTried: { type: Number, default: 0 },
    nodesVisited: { type: Number, default: 0 },
    truncated: { type: Boolean, default: false },
    durationMs: { type: Number, default: 0 },
  },
  explanation: {
    source: { type: String, enum: ['ai', 'unavailable'], default: 'unavailable' },
    provider: { type: String, default: null },
    model: { type: String, default: null },
    overview: { type: String, maxlength: 600, default: '' },
    perOption: [optionExplanationSchema],
  },
  appliedOptionId: { type: String, enum: [...COPILOT_OPTION_IDS, null], default: null },
  appliedAt: { type: Date, default: null },
  appliedBy: { type: ObjectId, ref: 'User', default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

copilotRunSchema.index({ student: 1, term: 1, createdAt: -1 });
copilotRunSchema.index({ term: 1, createdAt: -1 });

export const CopilotRun = mongoose.model('CopilotRun', copilotRunSchema);
