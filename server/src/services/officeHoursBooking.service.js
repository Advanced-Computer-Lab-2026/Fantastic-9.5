// Student side of office hours (#98): find an advisor's slots and book one.
import { OFFICE_HOURS_MAX_BOOKINGS_PER_ADVISOR, OFFICE_HOURS_MAX_UPCOMING_BOOKINGS } from '../constants/officeHours.js';
import { OfficeHourBlock } from '../models/OfficeHourBlock.js';
import { withOfficeHoursLock } from './officeHoursLock.js';
import { OfficeHourSlot } from '../models/OfficeHourSlot.js';
import { User } from '../models/User.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { advisorSlotView } from './officeHoursPublish.service.js';
import { createNotification } from './notification.service.js';
import { addOfficeHoursEvents } from './officeHoursGoogle.service.js';

// A slot as anyone but its advisor sees it: its state only, plus `mine` for the viewer's own booking.
function publicSlotView(slot, actor) {
  return {
    id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt, status: slot.status,
    blockReason: slot.blockReason ?? null, mine: String(slot.booking?.student ?? '') === actor.id,
  };
}

// Include full days so a second student can still see the unavailable stops.
export async function listOfficeHourAdvisors(now = new Date()) {
  const perBlock = await OfficeHourSlot.aggregate([
    { $match: { startsAt: { $gt: now } } },
    { $group: { _id: '$block', advisor: { $first: '$advisor' },
      free: { $sum: { $cond: [{ $eq: ['$status', 'free'] }, 1, 0] } },
      nextAt: { $min: { $cond: [{ $eq: ['$status', 'free'] }, '$startsAt', null] } } } },
  ]);
  const blocks = await OfficeHourBlock.find({ _id: { $in: perBlock.map((item) => item._id) } }).select('date').lean();
  const dateOf = new Map(blocks.map((block) => [String(block._id), block.date]));
  const summary = new Map();
  for (const item of perBlock) {
    const key = String(item.advisor);
    const entry = summary.get(key) ?? { days: new Set(), freeSlots: 0, nextAt: item.nextAt };
    entry.days.add(dateOf.get(String(item._id)));
    entry.freeSlots += item.free;
    if (item.nextAt && (!entry.nextAt || item.nextAt < entry.nextAt)) entry.nextAt = item.nextAt;
    summary.set(key, entry);
  }
  const advisors = await User.find({ _id: { $in: [...summary.keys()] }, role: 'advisor', isActive: true })
    .select('fullName email').lean();
  return advisors.map((advisor) => {
    const entry = summary.get(String(advisor._id));
    return { userId: String(advisor._id), fullName: advisor.fullName, email: advisor.email,
      days: [...entry.days].filter(Boolean).sort(), freeSlots: entry.freeSlots, nextAt: entry.nextAt };
  }).sort((a, b) => (a.nextAt?.getTime() ?? Infinity) - (b.nextAt?.getTime() ?? Infinity) || a.fullName.localeCompare(b.fullName));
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
async function bookingRefusal(id, now, session) {
  const slot = await OfficeHourSlot.findById(id).select('status startsAt').session(session).lean();
  if (!slot) return new NotFoundError('This slot no longer exists. Reload the office hours.');
  if (slot.startsAt <= now) return new ConflictError('This slot has already started. Choose a later one.');
  if (slot.status === 'booked') return new ConflictError('Someone just booked this slot. Choose another one.');
  return new ConflictError('This slot is not open for booking. Choose a free one.');
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The student's limits, checked against their bookings that have not ended yet: no two at the same time, at most
// OFFICE_HOURS_MAX_BOOKINGS_PER_ADVISOR with one advisor and OFFICE_HOURS_MAX_UPCOMING_BOOKINGS in all.
async function limitRefusal(actor, target, now, session) {
  const mine = await OfficeHourSlot.find({ 'booking.student': actor.id, status: 'booked', endsAt: { $gt: now } })
    .select('advisor startsAt endsAt').session(session).lean();
  if (mine.some((slot) => slot.startsAt < target.endsAt && slot.endsAt > target.startsAt)) {
    return new ConflictError('You already have office hours booked at this time. Choose another time.');
  }
  if (mine.filter((slot) => String(slot.advisor) === String(target.advisor)).length >= OFFICE_HOURS_MAX_BOOKINGS_PER_ADVISOR) {
    return new ConflictError(OFFICE_HOURS_MAX_BOOKINGS_PER_ADVISOR === 1
      ? 'You already have an upcoming booking with this advisor. Cancel it in My bookings to choose another time.'
      : `You can hold ${plural(OFFICE_HOURS_MAX_BOOKINGS_PER_ADVISOR, 'upcoming booking')} with one advisor. Cancel one in My bookings first.`);
  }
  if (mine.length >= OFFICE_HOURS_MAX_UPCOMING_BOOKINGS) {
    return new ConflictError(`You can hold ${plural(OFFICE_HOURS_MAX_UPCOMING_BOOKINGS, 'upcoming booking')} at a time. Cancel one in My bookings first.`);
  }
  return null;
}

// Book a free slot, in one transaction:
// - It first writes the student's lock document, so two bookings by one student (two tabs, two advisors, a double
//   click) conflict there; MongoDB retries the second after the first commits, and its checks then see the first.
// - The limits and clash checks above.
// - The update only matches { status: 'free' }, so when two students book the same slot at once exactly one
//   succeeds and the other gets a 409.
export async function bookSlot(actor, id, { topic }, now = new Date()) {
  const slot = await withOfficeHoursLock(actor.id, async (session) => {
    const target = await OfficeHourSlot.findById(id).select('advisor startsAt endsAt').session(session).lean();
    if (!target) throw new NotFoundError('This slot no longer exists. Reload the office hours.');
    const refusal = await limitRefusal(actor, target, now, session);
    if (refusal) throw refusal;
    const booked = await OfficeHourSlot.findOneAndUpdate(
      { _id: id, status: 'free', startsAt: { $gt: now } },
      { $set: { status: 'booked', blockReason: null, cancelledAt: null, cancelledBy: null,
        booking: { student: actor.id, topic, bookedAt: now, calendarEventIds: {} } } },
      { returnDocument: 'after', session },
    ).populate('block', 'location date').lean();
    if (!booked) throw await bookingRefusal(id, now, session);
    await createNotification({
      recipient: booked.advisor, title: 'Office hours booked', message: 'A student booked office hours: ' + topic,
      related: { kind: 'officeHourBooking', item: booked._id },
      dedupeKey: 'office-hours:' + booked._id + ':' + booked.booking.bookedAt.getTime(),
    }, { session });
    return booked;
  });

  // Google runs after commit so provider latency or failure cannot roll back a reservation.
  addOfficeHoursEvents(OfficeHourSlot, slot).catch((error) => {
    console.warn('Office-hours booking follow-up failed for slot %s: %s', slot._id, error.message);
  });

  const advisor = await User.findById(slot.advisor).select('fullName').lean();
  return {
    id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt, date: slot.block.date,
    location: slot.block.location, advisorName: advisor?.fullName ?? '', topic, bookedAt: slot.booking.bookedAt,
  };
}
