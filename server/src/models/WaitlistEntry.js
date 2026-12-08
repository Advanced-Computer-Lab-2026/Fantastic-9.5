import mongoose from 'mongoose';
import { SLOT_TYPES, WAITLIST_SKIP_REASONS, WAITLIST_STATUSES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// One advising student's place in the queue for a full lecture, tutorial or lab group.
// The queue is first come, first served: position is derived from `createdAt` (then `_id`) among the
// group's waiting entries, never stored. Entries are never deleted; leaving or enrolling changes status.
const waitlistEntrySchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    slotType: { type: String, enum: SLOT_TYPES, required: true },
    // _id of the CourseOffering.slots subdocument the student is waiting for
    slot: { type: ObjectId, required: true },
    status: { type: String, enum: WAITLIST_STATUSES, default: 'waiting' },
    statusChangedAt: { type: Date, default: null },
    // Set when the seat was given by a Coordinator's graduation-priority move rather than by queue order.
    priorityMove: { type: ObjectId, ref: 'SeatMove', default: null },
    // Latest time this student was passed over for a freed seat, and why. They keep their place.
    lastSkippedAt: { type: Date, default: null },
    lastSkipReason: { type: String, enum: [...WAITLIST_SKIP_REASONS, null], default: null },
    lastSkipMessage: { type: String, trim: true, default: null },
    // Why a closed entry was closed (shown to the student).
    closedNote: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

// One waiting place per student and group; history entries are unrestricted.
waitlistEntrySchema.index(
  { student: 1, slot: 1 },
  { unique: true, partialFilterExpression: { status: 'waiting' } }
);
// Queue order for a group.
waitlistEntrySchema.index({ offering: 1, slot: 1, status: 1, createdAt: 1, _id: 1 });
waitlistEntrySchema.index({ student: 1, term: 1, createdAt: -1 });

export const WaitlistEntry = mongoose.model('WaitlistEntry', waitlistEntrySchema);
