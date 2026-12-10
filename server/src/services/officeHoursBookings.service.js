import { createNotification } from './notification.service.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { buildOfficeHoursInvite } from './officeHoursCalendar.service.js';
import { removeOfficeHoursEvents } from './officeHoursGoogle.service.js';

function participant(actor) {
  if (actor.role === 'student') return { 'booking.student': actor.id };
  if (actor.role === 'advisor') return { advisor: actor.id };
  throw new NotFoundError();
}

// The shared router supplies the OfficeHourSlot model from the publishing scaffold.
export async function listMyBookings(Slot, actor, now = new Date()) {
  const slots = await Slot.find({ ...participant(actor), status: 'booked' })
    .populate('advisor booking.student', 'fullName').populate('block', 'location')
    .sort({ startsAt: 1 }).lean();
  const result = { upcoming: [], past: [] };
  for (const slot of slots) {
    const row = {
      id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt,
      bookedAt: slot.booking.bookedAt, topic: slot.booking.topic, location: slot.block.location,
      otherParty: (actor.role === 'advisor' ? slot.booking.student : slot.advisor).fullName,
      advisorId: String(slot.advisor?._id ?? slot.advisor),
      calendarAdded: Boolean(slot.booking.calendarEventIds?.[actor.role]),
    };
    result[slot.startsAt > now ? 'upcoming' : 'past'].push(row);
  }
  result.past.reverse();
  return result;
}

export async function getBookingInvite(Slot, actor, id) {
  const slot = await Slot.findOne({ _id: id, status: 'booked', ...participant(actor) })
    .populate('block', 'location').lean();
  if (!slot) throw new NotFoundError('This booking is unavailable.');
  return buildOfficeHoursInvite(slot);
}

export async function cancelBooking(Slot, actor, id, bookedAt) {
  const owner = participant(actor);
  let previous;
  await Slot.db.transaction(async (session) => {
    const now = new Date();
    previous = await Slot.findOneAndUpdate({
      _id: id, status: 'booked', ...owner, startsAt: { $gt: now },
      ...(bookedAt && { 'booking.bookedAt': bookedAt }),
    }, { $set: { status: 'free', booking: null, cancelledAt: now, cancelledBy: actor.id } },
    { returnDocument: 'before', session }).lean();
    if (!previous) throw new ConflictError('The booking has changed or already started.');
    await createNotification({
      recipient: actor.role === 'advisor' ? previous.booking.student : previous.advisor,
      related: { kind: 'officeHourBooking', item: id },
      title: 'Office hours cancelled', message: 'Your office-hours meeting was cancelled: ' + previous.booking.topic,
      dedupeKey: 'office-hours-cancel:' + id + ':' + previous.booking.bookedAt.toISOString(),
    }, { session });
  });
  await removeOfficeHoursEvents(previous);
  return { cancelled: true };
}
