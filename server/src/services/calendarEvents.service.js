import crypto from 'node:crypto';
import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { BadRequestError } from '../utils/errors.js';

const eventsUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const isoDate = (date) => date.toISOString().slice(0, 10);

export function calendarTermBounds(term) {
  return term ? {
    season: term.season,
    academicYear: term.academicYear,
    startDate: isoDate(term.termStartDate),
    endDate: isoDate(term.termEndDate),
    timeZone: UNIVERSITY_TIMEZONE,
  } : null;
}

function dateTime(date, minutes) {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + Math.floor(minutes / 1440));
  const hour = String(Math.floor(minutes / 60) % 24).padStart(2, '0');
  const minute = String(minutes % 60).padStart(2, '0');
  return { dateTime: `${isoDate(day)}T${hour}:${minute}:00`, timeZone: UNIVERSITY_TIMEZONE };
}

export function buildCalendarEvents(term, courses, owner) {
  const { startDate, endDate } = calendarTermBounds(term);
  // RRULE UNTIL is inclusive and UTC, while the term dates are Cairo calendar days.
  const until = new Date(startOfCampusDay(endDate, 1).getTime() - 1000)
    .toISOString().replace(/[-:]/g, '').replace('.000', '');
  const events = new Map();
  for (const course of courses) for (const group of course.groups) {
    group.sessions.forEach((session, index) => {
      const first = new Date(`${startDate}T00:00:00Z`);
      first.setUTCDate(first.getUTCDate() + (weekdays.indexOf(session.day) - first.getUTCDay() + 7) % 7);
      if (isoDate(first) > endDate) return;
      const sessionKey = `${term._id}:${course.offering}:${group.id}:${index}`;
      const slotType = group.type[0].toUpperCase() + group.type.slice(1);
      const title = `${course.code} - ${course.name}`;
      const instructor = course.instructors.length ? ` | Instructor: ${course.instructors.join(', ')}` : '';
      events.set(sessionKey, {
        offering: course.offering,
        slot: group.id,
        event: {
          summary: `${title} (${slotType})`,
          description: `${slotType} | ${title}${instructor}`,
          location: session.room,
          recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${until}`],
          start: dateTime(first, session.startMinute),
          end: dateTime(first, session.endMinute),
          extendedProperties: { private: { gucScheduleOwner: owner, gucScheduleSession: sessionKey } },
        },
      });
    });
  }
  return events;
}

export function newProviderEventId() {
  // Google event IDs allow lowercase base32hex. UUID hex is a valid subset.
  return crypto.randomUUID().replaceAll('-', '');
}

function eventRequest(accessToken, method, eventId, body) {
  return fetch(eventId ? `${eventsUrl}/${encodeURIComponent(eventId)}` : eventsUrl, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

function ownsEvent(event, owner, sessionKey) {
  const properties = event.extendedProperties?.private;
  return properties?.gucScheduleOwner === owner && properties?.gucScheduleSession === sessionKey;
}

export async function removeCalendarEvent(accessToken, item, owner) {
  const eventId = item.providerEventId;
  if (item.sessionKey) {
    const current = await eventRequest(accessToken, 'GET', eventId);
    if ([404, 410].includes(current.status)) return;
    if (!current.ok) throw new BadRequestError('Google Calendar could not verify an earlier event. Try syncing again.');
    const event = await current.json();
    if (event.status === 'cancelled' || !ownsEvent(event, owner, item.sessionKey)) return;
  }
  const response = await eventRequest(accessToken, 'DELETE', eventId);
  if (!response.ok && ![404, 410].includes(response.status)) {
    throw new BadRequestError('Google Calendar could not remove an earlier event. Try syncing again.');
  }
}

export async function saveCalendarEvent(accessToken, eventId, event) {
  const current = await eventRequest(accessToken, 'GET', eventId);
  if (current.status === 410) return false;
  if (current.status === 404) {
    const inserted = await eventRequest(accessToken, 'POST', null, { id: eventId, ...event });
    if (inserted.ok) return true;
    // An insert can have succeeded before its response was lost. Retry the same saved ID.
    throw new BadRequestError('Google Calendar could not confirm the new event. Try syncing again.');
  }
  if (!current.ok) throw new BadRequestError('Google Calendar could not verify an earlier event. Try syncing again.');
  const existing = await current.json();
  if (existing.status === 'cancelled') return false;
  const { gucScheduleOwner, gucScheduleSession } = event.extendedProperties.private;
  if (!ownsEvent(existing, gucScheduleOwner, gucScheduleSession)) {
    throw new BadRequestError('Google Calendar could not verify ownership of an earlier event.');
  }
  const updated = await eventRequest(accessToken, 'PATCH', eventId, event);
  if ([404, 410].includes(updated.status)) return false;
  if (!updated.ok) throw new BadRequestError('Google Calendar could not update an earlier event. Try syncing again.');
  return true;
}
