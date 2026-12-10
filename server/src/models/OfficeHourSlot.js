import mongoose from 'mongoose';
import { OFFICE_HOUR_BLOCK_REASONS, OFFICE_HOUR_SLOT_STATUSES } from '../constants/officeHours.js';

const { ObjectId } = mongoose.Schema.Types;

// The student's booking of a slot. Null while the slot is free or blocked.
// `calendarEventIds` holds the Google event id per participant ({ advisor, student }) once synced.
const bookingSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: 'User', required: true },
    topic: { type: String, required: true, trim: true },
    bookedAt: { type: Date, required: true },
    calendarEventIds: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  },
  { _id: false, minimize: false }
);

// One bookable stop on the office-hours line (#98).
// status: free (bookable) | booked (has `booking`) | blocked (closed by the advisor, see `blockReason`).
// Booking is a single findOneAndUpdate on { status: 'free' }, so two students can never hold one slot.
// Cancelling frees the slot again and records who cancelled and when.
const officeHourSlotSchema = new mongoose.Schema(
  {
    block: { type: ObjectId, ref: 'OfficeHourBlock', required: true },
    advisor: { type: ObjectId, ref: 'User', required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: { type: String, enum: OFFICE_HOUR_SLOT_STATUSES, default: 'free' },
    blockReason: { type: String, enum: [...OFFICE_HOUR_BLOCK_REASONS, null], default: null },
    booking: { type: bookingSchema, default: null },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

officeHourSlotSchema.pre('validate', function () {
  if (this.status === 'booked' && !this.booking) this.invalidate('booking', 'A booked slot needs its booking.');
  if (this.status !== 'booked' && this.booking) this.invalidate('booking', 'Only a booked slot has a booking.');
  if (this.status === 'blocked' && !this.blockReason) this.invalidate('blockReason', 'Say why the slot is blocked.');
  if (this.status !== 'blocked' && this.blockReason) this.invalidate('blockReason', 'Only a blocked slot has a reason.');
});

officeHourSlotSchema.index({ advisor: 1, startsAt: 1 });
officeHourSlotSchema.index({ block: 1, startsAt: 1 });
officeHourSlotSchema.index({ 'booking.student': 1, startsAt: 1 });

export const OfficeHourSlot = mongoose.model('OfficeHourSlot', officeHourSlotSchema);
