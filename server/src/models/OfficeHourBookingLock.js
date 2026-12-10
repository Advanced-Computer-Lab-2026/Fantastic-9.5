import mongoose from 'mongoose';

// Serialize booking-limit checks per student and publishing-overlap checks per advisor.
const officeHourBookingLockSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    revision: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export const OfficeHourBookingLock = mongoose.model('OfficeHourBookingLock', officeHourBookingLockSchema);
