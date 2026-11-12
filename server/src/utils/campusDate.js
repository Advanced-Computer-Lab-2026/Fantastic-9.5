import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';

const OFFSET = new Intl.DateTimeFormat('en-US', { timeZone: UNIVERSITY_TIMEZONE, timeZoneName: 'longOffset' });

// Minutes the university timezone is ahead of UTC at a given instant (Cairo observes daylight saving time).
function offsetMinutes(instant) {
  const label = OFFSET.formatToParts(instant).find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(label);
  return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
}

// The instant a campus calendar day ('YYYY-MM-DD', optionally shifted by whole days) begins. Invalid input gives an
// invalid Date, which callers reject.
export function startOfCampusDay(day, addDays = 0) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return new Date(NaN);
  const utcMidnight = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(utcMidnight.getTime())) return utcMidnight;
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() + addDays);
  return new Date(utcMidnight.getTime() - offsetMinutes(utcMidnight) * 60000);
}
