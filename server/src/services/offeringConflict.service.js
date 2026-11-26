// Room occupancy and the schedules affected by an Administrator's offering edits (#22, #25, #27).
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { ConflictError } from '../utils/errors.js';

const timeLabel = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const sessionsOverlap = (a, b) => a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;

// A room cannot host two meetings at once. Candidates are [{ label, sessions }].
export async function assertNoRoomClash(termId, candidates, { ignoreOfferingId, ignoreSlotId, replaceAllSlots = false } = {}) {
  const others = await CourseOffering.find({ term: termId, ...(ignoreOfferingId && { _id: { $ne: ignoreOfferingId } }) })
    .select('course slots').populate('course', 'code').lean();
  const flatten = (label, sessions) => sessions.map((session) => ({ label, ...session }));
  const existing = others.flatMap((offering) => offering.slots.flatMap((slot) => flatten(
    `${offering.course?.code ?? 'another course'} ${slot.type} group ${slot.groupNumber}`, slot.sessions)));
  const sameOffering = ignoreOfferingId && !replaceAllSlots
    ? await CourseOffering.findById(ignoreOfferingId).select('course slots').populate('course', 'code').lean()
    : null;
  if (sameOffering) {
    for (const slot of sameOffering.slots) {
      if (String(slot._id) === String(ignoreSlotId)) continue;
      existing.push(...flatten(`${sameOffering.course?.code ?? 'this course'} ${slot.type} group ${slot.groupNumber}`, slot.sessions));
    }
  }
  const proposed = candidates.flatMap(({ label, sessions }) => flatten(label, sessions));
  proposed.forEach((session, index) => {
    const clash = [...existing, ...proposed.slice(index + 1)].find((other) => session.room === other.room && sessionsOverlap(session, other));
    if (clash) {
      throw new ConflictError(`Room ${session.room} is already booked on ${session.day} ${timeLabel(clash.startMinute)}–${timeLabel(clash.endMinute)} for ${clash.label}. Choose another room or time for ${session.label}.`);
    }
  });
}

// A different room does not make an overlap safe for a student attending both groups.
export async function assertNoAssignedTimetableClash(termId, slotId, proposedSessions) {
  const filter = { term: termId, $or: SLOT_TYPES.map((type) => ({ [`entries.${type}Slot`]: slotId })) };
  const [schedules, templates] = await Promise.all([
    Schedule.find(filter).select('entries').lean(),
    ScheduleTemplate.find(filter).select('entries').lean(),
  ]);
  const affected = [...schedules, ...templates];
  if (!affected.length) return;
  const offeringIds = [...new Set(affected.flatMap((record) => record.entries.map((entry) => String(entry.offering))))];
  const offerings = await CourseOffering.find({ _id: { $in: offeringIds } }).select('course slots').populate('course', 'code').lean();
  const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
  for (const record of affected) {
    for (const entry of record.entries) {
      const offering = byId.get(String(entry.offering));
      if (!offering) continue;
      for (const type of SLOT_TYPES) {
        const assigned = entry[`${type}Slot`];
        if (!assigned || String(assigned) === String(slotId)) continue;
        const slot = offering.slots.find((item) => String(item._id) === String(assigned));
        const clash = slot?.sessions.find((session) => proposedSessions.some((proposed) => sessionsOverlap(proposed, session)));
        if (clash) {
          throw new ConflictError(`This change would clash with ${offering.course?.code ?? 'another course'} ${slot.type} group ${slot.groupNumber} on ${clash.day} ${timeLabel(clash.startMinute)}–${timeLabel(clash.endMinute)} in an existing schedule or template. Choose another time or move those assignments first.`);
        }
      }
    }
  }
}
