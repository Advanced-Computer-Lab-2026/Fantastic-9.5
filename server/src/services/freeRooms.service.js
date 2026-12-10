import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CAMPUS_PERIODS, CAMPUS_REGULAR_PERIOD_COUNT } from '../constants/academicRules.js';

function termSummary(term) {
  return {
    id: String(term._id),
    ...(term.academicYear && { academicYear: term.academicYear }),
    ...(term.season && { season: term.season }),
    ...(term.teachingStartDate && { teachingStartDate: term.teachingStartDate }),
    ...(term.teachingEndDate && { teachingEndDate: term.teachingEndDate }),
  };
}

// Record only occupancy. Course and student details are unnecessary for room lookup.
export function weeklyRooms(offerings) {
  const rooms = new Map();
  for (const offering of offerings) {
    for (const slot of offering.slots) {
      for (const session of slot.sessions) {
        const name = session.room?.trim().replace(/\s+/g, ' ').toUpperCase();
        if (!name) continue;
        if (!rooms.has(name)) rooms.set(name, {});
        const days = rooms.get(name);
        const periods = days[session.day] ??= new Set();
        CAMPUS_PERIODS.forEach(([start, end], index) => {
          if (session.startMinute < end && session.endMinute > start) periods.add(index + 1);
        });
      }
    }
  }
  return Array.from(rooms, ([name, days]) => ({
    name, busy: Object.fromEntries(Object.entries(days).map(([day, periods]) => [day, [...periods].sort((a, b) => a - b)])),
  })).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

export async function getFreeRooms(date) {
  const start = new Date(date + 'T00:00:00Z');
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  const terms = await AcademicTerm.find({ teachingStartDate: { $lt: end }, teachingEndDate: { $gte: start } })
    .select('_id academicYear season teachingStartDate teachingEndDate').lean();
  if (!terms.length) {
    return {
      date,
      status: 'outside-teaching-period',
      terms: [],
      regularPeriods: CAMPUS_REGULAR_PERIOD_COUNT,
      periods: CAMPUS_PERIODS,
      rooms: [],
    };
  }
  const offerings = await CourseOffering.find({ term: { $in: terms.map(term => term._id) }, isPublished: true })
    .select('slots.sessions').lean();
  return {
    date,
    status: 'teaching-period',
    terms: terms.map(termSummary),
    regularPeriods: CAMPUS_REGULAR_PERIOD_COUNT,
    periods: CAMPUS_PERIODS,
    rooms: weeklyRooms(offerings),
  };
}
