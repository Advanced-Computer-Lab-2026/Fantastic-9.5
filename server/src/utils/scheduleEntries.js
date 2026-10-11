import { SLOT_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ConflictError } from './errors.js';

export function requiredSlotTypes(offering) {
  // Language courses have no contact-hour breakdown; use their available slot types.
  const hasBreakdown = SLOT_TYPES.some((type) => offering.course[`${type}Hours`] > 0);
  return SLOT_TYPES.filter((type) => hasBreakdown
    ? offering.course[`${type}Hours`] > 0
    : offering.slots.some((slot) => slot.type === type));
}

export function validateScheduleEntries(entries, offerings, scope) {
  if (!entries?.length) throw new BadRequestError('The template needs at least one course before assignment.');
  const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const meetings = [];
  const courses = new Set();
  for (const entry of entries) {
    const offering = byId.get(String(entry.offering));
    if (!offering?.course || String(offering.term) !== String(scope.term) || !offering.isPublished) {
      throw new BadRequestError('Each course must have a published offering in the selected term. Refresh the offerings and try again.');
    }
    if (!offering.eligibleGroups.some((group) => group.major === scope.major && group.semester === scope.semester)) {
      throw new BadRequestError(`${offering.course.code} is not offered for this major and semester.`);
    }
    if (courses.has(String(offering.course._id))) {
      throw new BadRequestError('A course can appear only once in a template.');
    }
    courses.add(String(offering.course._id));
    const required = requiredSlotTypes(offering);
    if (required.length === 0) {
      throw new BadRequestError(`${offering.course.code} has no schedulable slots. Ask an Administrator to complete its offering.`);
    }
    for (const type of SLOT_TYPES) {
      const slotId = entry[`${type}Slot`];
      if (!required.includes(type)) {
        if (slotId) throw new BadRequestError(`${offering.course.code} does not require a ${type} slot.`);
        continue;
      }
      const slot = offering.slots.find((item) => String(item._id) === String(slotId) && item.type === type);
      if (!slot || !slot.sessions.length) {
        throw new BadRequestError(`Choose a valid ${type} group for ${offering.course.code}.`);
      }
      for (const session of slot.sessions) {
        const conflict = meetings.find((meeting) => meeting.day === session.day
          && meeting.startMinute < session.endMinute && session.startMinute < meeting.endMinute);
        if (conflict) {
          throw new ConflictError(`${offering.course.code} ${type} overlaps ${conflict.label} on ${session.day}. Choose different groups.`);
        }
        meetings.push({ ...session, label: `${offering.course.code} ${type}` });
      }
    }
  }
}
