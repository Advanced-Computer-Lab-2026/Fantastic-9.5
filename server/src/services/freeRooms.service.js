import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { MINUTES_PER_DAY, WEEK_DAYS } from '../constants/academicRules.js';

// Only rooms seen in a published timetable for these terms are known to the finder.
export function roomWindows(offerings, weekday) {
  const rooms = new Map();
  for (const offering of offerings) {
    for (const slot of offering.slots) {
      for (const session of slot.sessions) {
        const room = session.room.trim().replace(/\s+/g, ' ').toUpperCase();
        if (!rooms.has(room)) rooms.set(room, []);
        if (session.day === weekday) rooms.get(room).push(session);
      }
    }
  }

  return Array.from(rooms, ([room, sessions]) => {
    const openings = [];
    let cursor = 0;
    for (const { startMinute, endMinute } of sessions.sort((a, b) => a.startMinute - b.startMinute)) {
      if (startMinute > cursor) openings.push({ startMinute: cursor, endMinute: startMinute });
      cursor = Math.max(cursor, endMinute);
    }
    if (cursor < MINUTES_PER_DAY) openings.push({ startMinute: cursor, endMinute: MINUTES_PER_DAY });
    return { room, openings };
  }).sort((a, b) => a.room.localeCompare(b.room, 'en', { numeric: true }));
}

export async function getFreeRooms(date) {
  // AcademicTerm dates use UTC date labels. The caller supplies a Cairo calendar date.
  const start = new Date(date + 'T00:00:00Z');
  const weekday = start.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toLowerCase();
  if (!WEEK_DAYS.includes(weekday)) return { date, status: 'non-teaching-day', rooms: [] };
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  const terms = await AcademicTerm.find({ teachingStartDate: { $lt: end }, teachingEndDate: { $gte: start } })
    .select('_id').lean();
  if (!terms.length) return { date, status: 'outside-teaching-period', rooms: [] };
  const offerings = await CourseOffering.find({ term: { $in: terms.map(term => term._id) }, isPublished: true })
    .select('slots.sessions').lean();
  return { date, status: 'teaching-day', rooms: roomWindows(offerings, weekday) };
}
