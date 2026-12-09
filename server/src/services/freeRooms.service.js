import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CAMPUS_PERIODS } from '../constants/academicRules.js';

// Record only occupancy. Course and student details are unnecessary for room lookup.
export function weeklyRooms(offerings) {
  const rooms = new Map();
  for (const offering of offerings) {
    for (const slot of offering.slots) {
      for (const session of slot.sessions) {
        const name = session.room.trim().replace(/\s+/g, ' ').toUpperCase();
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
    .select('_id').lean();
  if (!terms.length) return { status: 'outside-teaching-period', rooms: [], periods: CAMPUS_PERIODS };
  const offerings = await CourseOffering.find({ term: { $in: terms.map(term => term._id) }, isPublished: true })
    .select('slots.sessions').lean();
  return { status: 'teaching-period', rooms: weeklyRooms(offerings), periods: CAMPUS_PERIODS };
}
