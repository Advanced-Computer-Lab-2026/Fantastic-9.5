import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';

const OFFSET = new Intl.DateTimeFormat('en-US', { timeZone: UNIVERSITY_TIMEZONE, timeZoneName: 'longOffset' });

// Minutes the university timezone is ahead of UTC at a given instant (Cairo observes daylight saving time).
function offsetMinutes(instant) {
  const label = OFFSET.formatToParts(instant).find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(label);
  return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
}

// The instant of a Cairo wall-clock time: `minute` minutes after midnight on campus day 'YYYY-MM-DD'
// (e.g. 600 for 10:00). Correct on daylight-saving days too. Invalid input gives an invalid Date.
export function campusInstant(day, minute) {
  if (!Number.isInteger(minute) || minute < 0 || minute > 24 * 60) return new Date(NaN);
  if (Number.isNaN(startOfCampusDay(day).getTime())) return new Date(NaN);
  const wall = new Date(`${day}T00:00:00.000Z`).getTime() + minute * 60000;
  const guess = wall - offsetMinutes(new Date(wall)) * 60000;
  return new Date(wall - offsetMinutes(new Date(guess)) * 60000);
}

// The instant a campus calendar day ('YYYY-MM-DD', optionally shifted by whole days) begins. Invalid input gives an
// invalid Date, which callers reject.
export function startOfCampusDay(day, addDays = 0) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return new Date(NaN);
  const utcMidnight = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(utcMidnight.getTime()) || utcMidnight.toISOString().slice(0, 10) !== day) return new Date(NaN);
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() + addDays);
  const midnight = utcMidnight.getTime();
  const offset = offsetMinutes(utcMidnight);
  const candidate = new Date(midnight - offset * 60000);
  // At Cairo's spring transition, midnight is skipped and the campus day starts at 01:00.
  return new Date(midnight - Math.min(offset, offsetMinutes(candidate)) * 60000);
}
