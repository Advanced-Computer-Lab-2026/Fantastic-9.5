import mongoose from 'mongoose';

// One document per student, written at the start of every office-hours booking transaction (#98).
// Two bookings by the same student then conflict on this write, so MongoDB retries the second one after the
// first commits and it re-runs the limit and clash checks against the first booking. `_id` is the student's id.
const officeHourBookingLockSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastBookingAt: { type: Date, required: true },
  },
  { versionKey: false }
);

export const OfficeHourBookingLock = mongoose.model('OfficeHourBookingLock', officeHourBookingLockSchema);
