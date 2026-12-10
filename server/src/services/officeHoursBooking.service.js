// Student side of office hours (#98): find an advisor's slots and book one.
import { OfficeHourBlock } from '../models/OfficeHourBlock.js';
import { OfficeHourSlot } from '../models/OfficeHourSlot.js';
import { User } from '../models/User.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { advisorSlotView } from './officeHoursPublish.service.js';

// A slot as anyone but its advisor sees it: its state only, plus `mine` for the viewer's own booking.
function publicSlotView(slot, actor) {
  return {
    id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt, status: slot.status,
    blockReason: slot.blockReason ?? null, mine: String(slot.booking?.student ?? '') === actor.id,
  };
}

// Advisors with at least one free upcoming slot, and the days they have them: the student's pickers.
export async function listOfficeHourAdvisors(now = new Date()) {
  const blockIds = await OfficeHourSlot.distinct('block', { status: 'free', startsAt: { $gt: now } });
  const blocks = await OfficeHourBlock.find({ _id: { $in: blockIds } }).select('advisor date').lean();
  const days = new Map();
  for (const block of blocks) {
    const key = String(block.advisor);
    days.set(key, new Set([...(days.get(key) ?? []), block.date]));
  }
  const advisors = await User.find({ _id: { $in: [...days.keys()] }, role: 'advisor', isActive: true })
    .select('fullName email').sort({ fullName: 1 }).lean();
  return advisors.map((advisor) => ({
    userId: String(advisor._id), fullName: advisor.fullName, email: advisor.email,
    days: [...days.get(String(advisor._id))].sort(),
  }));
}

// One advisor's office hours on one campus day, each block with its slots in time order.
export async function listSlots(actor, { advisor, date }) {
  const owner = await User.findOne({ _id: advisor, role: 'advisor', isActive: true }).select('fullName').lean();
  if (!owner) throw new NotFoundError('This advisor is not available. Choose another one.');
  const blocks = await OfficeHourBlock.find({ advisor, date }).sort({ startsAt: 1 }).lean();
  const own = actor.role === 'advisor' && actor.id === advisor;
  const query = OfficeHourSlot.find({ block: { $in: blocks.map((block) => block._id) } }).sort({ startsAt: 1 });
  if (own) query.populate('booking.student', 'fullName');
  const slots = await query.lean();
  return {
    advisor: { id: advisor, fullName: owner.fullName }, date,
    blocks: blocks.map((block) => ({
      id: String(block._id), startTime: block.startTime, endTime: block.endTime,
      slotLengthMinutes: block.slotLengthMinutes, location: block.location,
      slots: slots.filter((slot) => String(slot.block) === String(block._id))
        .map((slot) => (own ? advisorSlotView(slot) : publicSlotView(slot, actor))),
    })),
  };
}

// Why a slot could not be booked, read after the atomic update failed.
async function bookingRefusal(id, now) {
  const slot = await OfficeHourSlot.findById(id).select('status startsAt').lean();
  if (!slot) return new NotFoundError('This slot no longer exists. Reload the office hours.');
  if (slot.startsAt <= now) return new ConflictError('This slot has already started. Choose a later one.');
  if (slot.status === 'booked') return new ConflictError('Someone just booked this slot. Choose another one.');
  return new ConflictError('This slot is not open for booking. Choose a free one.');
}

// Book a free slot. The update only matches { status: 'free' }, so when two students book the same slot at
// once exactly one succeeds and the other gets a 409.
export async function bookSlot(actor, id, { topic }, now = new Date()) {
  const target = await OfficeHourSlot.findById(id).select('startsAt endsAt').lean();
  if (!target) throw new NotFoundError('This slot no longer exists. Reload the office hours.');
  const clash = await OfficeHourSlot.exists({
    'booking.student': actor.id, status: 'booked', startsAt: { $lt: target.endsAt }, endsAt: { $gt: target.startsAt },
  });
  if (clash) throw new ConflictError('You already have office hours booked at this time.');

  const slot = await OfficeHourSlot.findOneAndUpdate(
    { _id: id, status: 'free', startsAt: { $gt: now } },
    { $set: { status: 'booked', blockReason: null, cancelledAt: null, cancelledBy: null,
      booking: { student: actor.id, topic, bookedAt: now, calendarEventIds: {} } } },
    { returnDocument: 'after' },
  ).populate('block', 'location date').populate('advisor', 'fullName').lean();
  if (!slot) throw await bookingRefusal(id, now);

  // Adham (merge point): notify the advisor and add the Google Calendar events here —
  // await onOfficeHoursBooked(OfficeHourSlot, slot). It must never fail the booking.

  return {
    id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt, date: slot.block.date,
    location: slot.block.location, advisorName: slot.advisor.fullName, topic, bookedAt: slot.booking.bookedAt,
  };
}
