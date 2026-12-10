import mongoose from 'mongoose';
import { OfficeHourBookingLock } from '../models/OfficeHourBookingLock.js';

// Initialize outside the transaction so concurrent first-time callers can both acquire the same lock.
// Incrementing always writes, even when two requests arrive in the same millisecond.
export async function withOfficeHoursLock(userId, work) {
  await OfficeHourBookingLock.updateOne({ _id: userId }, { $setOnInsert: { revision: 0 } }, { upsert: true });
  return mongoose.connection.transaction(async (session) => {
    await OfficeHourBookingLock.updateOne({ _id: userId }, { $inc: { revision: 1 } }, { session });
    return work(session);
  });
}
