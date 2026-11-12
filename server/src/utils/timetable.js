import { SLOT_TYPES } from '../constants/academicRules.js';

// Two weekly sessions clash when they share a day and their time ranges overlap.
export function sessionsOverlap(a, b) {
  return a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
}

// One meeting per session of every slot assigned in `entries`, labelled like "CSEN 401 lecture group 2".
// `offeringById` maps offering IDs to offerings with `slots` and a populated `course.code`.
export function assignedMeetings(entries, offeringById) {
  const meetings = [];
  for (const entry of entries ?? []) {
    const offering = offeringById.get(String(entry.offering));
    if (!offering) continue;
    for (const type of SLOT_TYPES) {
      const slot = offering.slots.find((item) => String(item._id) === String(entry[`${type}Slot`]));
      if (!slot) continue;
      const label = `${offering.course?.code ?? 'Course'} ${type} group ${slot.groupNumber}`;
      for (const session of slot.sessions) {
        meetings.push({ ...session, offering: String(offering._id), type, slotId: String(slot._id), label });
      }
    }
  }
  return meetings;
}

// Labels of meetings in `others` that clash with any session of `slot`.
export function clashesFor(slot, others) {
  const labels = new Set();
  for (const session of slot.sessions) {
    for (const meeting of others) if (sessionsOverlap(session, meeting)) labels.add(meeting.label);
  }
  return [...labels];
}
