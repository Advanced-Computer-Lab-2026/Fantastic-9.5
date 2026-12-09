import { createHash } from 'node:crypto';
import { CalendarConnection } from '../models/CalendarConnection.js';
import { freshAccessToken } from './calendar.service.js';
import { removeCalendarEvent, saveCalendarEvent } from './calendarEvents.service.js';
import { createNotification } from './notification.service.js';
import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';

function bookingKey(slot) {
  return 'office-hours:' + slot._id + ':' + new Date(slot.booking.bookedAt).getTime();
}

async function withCalendars(slot, callback) {
  const participants = { advisor: slot.advisor, student: slot.booking.student };
  await Promise.all(Object.entries(participants).map(async ([role, user]) => {
    try {
      const connection = await CalendarConnection.findOne({ user, provider: 'google', status: 'connected' })
        .select('+accessToken +refreshToken');
      if (connection) await callback(role, String(connection._id), await freshAccessToken(connection));
    } catch {
      console.warn('Office-hours calendar operation failed for %s on slot %s', role, slot._id);
    }
  }));
}

// Call after the atomic booking succeeds. Pass the saved slot with its block populated.
export async function onOfficeHoursBooked(Slot, slot) {
  const key = bookingKey(slot);
  await createNotification({ recipient: slot.advisor, title: 'Office hours booked',
    message: 'A student booked office hours: ' + slot.booking.topic, dedupeKey: key });
  await withCalendars(slot, async (role, owner, token) => {
    const eventId = createHash('sha256').update(owner + ':' + key).digest('hex');
    const event = {
      summary: 'Office hours', description: slot.booking.topic, location: slot.block.location,
      start: { dateTime: new Date(slot.startsAt).toISOString(), timeZone: UNIVERSITY_TIMEZONE },
      end: { dateTime: new Date(slot.endsAt).toISOString(), timeZone: UNIVERSITY_TIMEZONE },
      extendedProperties: { private: { gucScheduleOwner: owner, gucScheduleSession: key } },
    };
    if (!await saveCalendarEvent(token, eventId, event)) return;
    const saved = await Slot.updateOne({ _id: slot._id, status: 'booked', 'booking.bookedAt': slot.booking.bookedAt },
      { $set: { ['booking.calendarEventIds.' + role]: eventId } });
    if (!saved.matchedCount) {
      // Cancellation won the race while Google was creating the event.
      await removeCalendarEvent(token, { providerEventId: eventId, sessionKey: key }, owner);
    }
  });
}

export async function removeOfficeHoursEvents(slot) {
  await withCalendars(slot, async (role, owner, token) => {
    const providerEventId = slot.booking.calendarEventIds?.[role];
    if (providerEventId) await removeCalendarEvent(token, { providerEventId, sessionKey: bookingKey(slot) }, owner);
  });
}
