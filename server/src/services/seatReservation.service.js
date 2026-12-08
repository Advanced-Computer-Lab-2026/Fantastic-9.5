// Seat accounting for advising draft schedules (#72, #76, #77, #78).
// Every seat write is a conditional atomic update on the slot's assignedCount and must run
// inside the caller's transaction, so two users can never take the same final seat and a
// failed save never leaves a seat half-claimed.
import { CourseOffering } from '../models/CourseOffering.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { ConflictError } from '../utils/errors.js';

// "offering:slot" → { offering, slot } for every slot assigned in a list of schedule entries.
export function seatsOf(entries) {
  const result = new Map();
  for (const entry of entries ?? []) {
    for (const type of SLOT_TYPES) {
      const slot = entry[`${type}Slot`];
      if (slot) result.set(`${entry.offering}:${slot}`, { offering: String(entry.offering), slot: String(slot) });
    }
  }
  return result;
}

async function releaseSeat({ offering, slot }, session) {
  const result = await CourseOffering.updateOne(
    { _id: offering, slots: { $elemMatch: { _id: slot, assignedCount: { $gte: 1 } } } },
    { $inc: { 'slots.$.assignedCount': -1 } },
    { session }
  );
  // A deleted offering or slot has no seat left to give back; anything else is a real inconsistency.
  if (result.modifiedCount !== 1 && await CourseOffering.exists({ _id: offering, 'slots._id': slot }).session(session)) {
    throw new ConflictError('An existing seat could not be released. Ask an Administrator to check the offering.');
  }
}

async function claimSeat({ offering, slot }, session) {
  const current = await CourseOffering.findOne({ _id: offering, 'slots._id': slot }).select('slots').session(session).lean();
  const target = current?.slots.find((item) => String(item._id) === slot);
  if (!target) throw new ConflictError('This group no longer exists. Reload the available groups.');
  // Filtering on the capacity read above also protects against a concurrent capacity change.
  const result = await CourseOffering.updateOne(
    { _id: offering, isPublished: true,
      slots: { $elemMatch: { _id: slot, capacity: target.capacity, assignedCount: { $lt: target.capacity } } } },
    { $inc: { 'slots.$.assignedCount': 1 } },
    { session }
  );
  if (result.modifiedCount !== 1) {
    throw new ConflictError('This group is now full or no longer published. Reload the available groups and choose another one.');
  }
}

// Releases seats that are only in `previous` and claims seats that are only in `next`.
// Releases run first so moving within the same offering never needs an extra free seat.
// Returns the released seats so the caller can announce them (utils/seatEvents.js) after commit.
export async function syncSeats(previousEntries, nextEntries, session) {
  const previous = seatsOf(previousEntries);
  const next = seatsOf(nextEntries);
  const released = [];
  for (const [key, seat] of previous) if (!next.has(key)) { await releaseSeat(seat, session); released.push(seat); }
  for (const [key, seat] of next) if (!previous.has(key)) await claimSeat(seat, session);
  return released;
}
