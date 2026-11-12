import mongoose from 'mongoose';
import { ROLES, SCHEDULE_ACTIVITY_ACTIONS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Append-only history of staff actions on an advising student's schedule (#123): processing (#81)
// and reopening (#82). Entries are written by the services that perform those actions, in the same
// transaction, through recordScheduleActivity — never by a client — and are never updated or deleted.
// scheduleVersion counts processings of the student's schedule in the term: a 'processed' entry is
// version N, and a 'reopened' entry names the version N that was reopened.
// performedByRole is a snapshot, so the entry stays accurate if the staff member's role changes.
const scheduleActivitySchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    action: { type: String, enum: SCHEDULE_ACTIVITY_ACTIONS, required: true },
    scheduleVersion: { type: Number, min: 1, required: true },
    performedBy: { type: ObjectId, ref: 'User', required: true },
    performedByRole: { type: String, enum: ROLES, required: true },
    // Required when the action is a reopening (#82)
    reopenReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
      validate: {
        validator: function (reason) {
          return this.action !== 'reopened' || Boolean(reason);
        },
        message: 'A reopening must record its reason',
      },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

scheduleActivitySchema.index({ student: 1, createdAt: -1 });
scheduleActivitySchema.index({ createdAt: -1 });

export const ScheduleActivity = mongoose.model('ScheduleActivity', scheduleActivitySchema);
