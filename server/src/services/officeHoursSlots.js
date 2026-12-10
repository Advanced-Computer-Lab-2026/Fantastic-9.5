// Pure helpers shared by the office-hours services (#98): Cairo dates and cutting a block into slots.
import { UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';
import { campusInstant } from '../utils/campusDate.js';

const CAMPUS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: UNIVERSITY_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

// 'YYYY-MM-DD' of the campus day an instant falls on.
export const campusDay = (instant = new Date()) => CAMPUS_DAY.format(instant);

// '09:30' → 570; anything else → NaN.
export function minutesOf(time) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(time));
  if (!match) return NaN;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : NaN;
}

// The slots of a block, in order: { startsAt, endsAt } for each full `slotLengthMinutes` between start
// and end. A remainder shorter than one slot is left out.
export function generateSlots({ date, startTime, endTime, slotLengthMinutes }) {
  const from = minutesOf(startTime);
  const to = minutesOf(endTime);
  const slots = [];
  for (let minute = from; minute + slotLengthMinutes <= to; minute += slotLengthMinutes) {
    slots.push({ startsAt: campusInstant(date, minute), endsAt: campusInstant(date, minute + slotLengthMinutes) });
  }
  return slots;
}
