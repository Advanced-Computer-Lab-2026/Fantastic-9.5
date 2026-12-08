import mongoose from 'mongoose';
import { SEAT_MOVE_ACTIONS, SEAT_MOVE_REASON_MAX_LENGTH, SLOT_TYPES } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// Append-only log of graduation-priority seating: a Coordinator moved a student who is not close to
// graduating to another group of the same course (or removed them from the course when no group had a
// free seat) so that a graduation-priority student on the waitlist could take the seat.
const seatMoveSchema = new mongoose.Schema(
  {
    term: { type: ObjectId, ref: 'AcademicTerm', required: true },
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    slotType: { type: String, enum: SLOT_TYPES, required: true },
    action: { type: String, enum: SEAT_MOVE_ACTIONS, required: true },
    // The student who gave up the seat, and the groups they moved from and to (null when removed).
    student: { type: ObjectId, ref: 'User', required: true },
    fromSlot: { type: ObjectId, required: true },
    fromGroupNumber: { type: Number, required: true },
    toSlot: { type: ObjectId, default: null },
    toGroupNumber: { type: Number, default: null },
    // The graduation-priority student who received the seat, and their waitlist entry.
    beneficiary: { type: ObjectId, ref: 'User', required: true },
    waitlistEntry: { type: ObjectId, ref: 'WaitlistEntry', required: true },
    reason: { type: String, required: true, trim: true, maxlength: SEAT_MOVE_REASON_MAX_LENGTH },
    performedBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

seatMoveSchema.index({ offering: 1, createdAt: -1 });
seatMoveSchema.index({ student: 1, createdAt: -1 });

export const SeatMove = mongoose.model('SeatMove', seatMoveSchema);
