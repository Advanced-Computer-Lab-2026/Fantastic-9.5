import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';

function stamp(value) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeText(value) {
  return String(value).replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replaceAll(';', '\\;').replaceAll(',', '\\,');
}

// RFC 5545 counts octets, including the space at the start of each continuation.
function fold(line) {
  const segments = [];
  let segment = '';
  let length = 0;
  for (const character of line) {
    const bytes = Buffer.byteLength(character);
    if (length + bytes > 75) {
      segments.push(segment);
      segment = ' ';
      length = 1;
    }
    segment += character;
    length += bytes;
  }
  return [...segments, segment].join('\r\n');
}

export function buildOfficeHoursInvite(slot) {
  const bookedAt = new Date(slot.booking.bookedAt);
  // UTC instants preserve the Cairo meeting time even at a daylight-saving transition.
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GUC//Office Hours//EN',
    'CALSCALE:GREGORIAN', 'X-WR-TIMEZONE:' + UNIVERSITY_TIMEZONE, 'BEGIN:VEVENT',
    'UID:' + slot._id + '-' + bookedAt.getTime() + '@office-hours.guc',
    'DTSTAMP:' + stamp(bookedAt), 'DTSTART:' + stamp(slot.startsAt), 'DTEND:' + stamp(slot.endsAt),
    'SUMMARY:Office hours', 'LOCATION:' + escapeText(slot.block.location),
    'DESCRIPTION:' + escapeText(slot.booking.topic), 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
