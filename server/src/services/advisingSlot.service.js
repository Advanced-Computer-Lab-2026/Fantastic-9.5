// Lecture, tutorial and lab slots for advising draft schedules:
// #75 view a course's groups with remaining capacity, #76 assign, #77 change, #78 remove.
// Seats are reserved and released atomically by saveEntries (seatReservation.service.js).
import { CourseOffering } from '../models/CourseOffering.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { requiredSlotTypes } from '../utils/scheduleEntries.js';
import { assignedMeetings, clashesFor } from '../utils/timetable.js';
import { getContext, saveEntries } from './advisingSchedule.service.js';

async function loadOfferings(entries, session = null) {
  const query = CourseOffering.find({ _id: { $in: entries.map((entry) => entry.offering) } })
    .populate('course', 'code name creditHours lectureHours tutorialHours labHours');
  if (session) query.session(session);
  const offerings = await query.lean();
  return new Map(offerings.map((offering) => [String(offering._id), offering]));
}

// The draft entry and offering for a course; the course must already be in the draft.
function findCourseEntry(entries, offeringById, courseId) {
  const entry = entries.find((item) => String(offeringById.get(String(item.offering))?.course?._id) === String(courseId));
  if (!entry) throw new NotFoundError('This course is not in the draft schedule. Add it first, then choose its groups.');
  return { entry, offering: offeringById.get(String(entry.offering)) };
}

// Meetings of every assigned slot except the given course's slots of the given types.
function otherMeetings(entries, offeringById, offeringId, types) {
  return assignedMeetings(entries, offeringById)
    .filter((meeting) => meeting.offering !== String(offeringId) || !types.includes(meeting.type));
}

// #75
export async function getCourseSlots(studentId, courseId, actor) {
  const { schedule } = await getContext(studentId, actor);
  if (!schedule) throw new ConflictError('Create a draft schedule before choosing groups.');
  const offeringById = await loadOfferings(schedule.entries);
  const { entry, offering } = findCourseEntry(schedule.entries, offeringById, courseId);
  const required = requiredSlotTypes(offering);
  const groups = Object.fromEntries(SLOT_TYPES.filter((type) => required.includes(type)).map((type) => {
    const others = otherMeetings(schedule.entries, offeringById, offering._id, [type]);
    const slots = offering.slots.filter((slot) => slot.type === type).sort((a, b) => a.groupNumber - b.groupNumber)
      .map((slot) => {
        const assigned = String(entry[`${type}Slot`]) === String(slot._id);
        const remainingCapacity = slot.capacity - slot.assignedCount;
        return { slotId: String(slot._id), groupNumber: slot.groupNumber, sessions: slot.sessions,
          capacity: slot.capacity, remainingCapacity, assigned,
          full: !assigned && remainingCapacity <= 0, clashesWith: clashesFor(slot, others) };
      });
    return [type, slots];
  }));
  return {
    course: { courseId: String(offering.course._id), offeringId: String(offering._id), code: offering.course.code,
      name: offering.course.name, creditHours: offering.course.creditHours, isPublished: offering.isPublished },
    requiredSlotTypes: required,
    assigned: Object.fromEntries(SLOT_TYPES.map((type) => [type, entry[`${type}Slot`] ? String(entry[`${type}Slot`]) : null])),
    groups,
    version: schedule.__v ?? 0,
  };
}

// #76 assign and #77 change: `slots` maps one or more slot types to the chosen slot IDs.
export async function assignSlots(studentId, courseId, slots, expectedVersion, actor) {
  return saveEntries(studentId, actor, expectedVersion, async ({ term, schedule, session }) => {
    const offeringById = await loadOfferings(schedule.entries, session);
    const { entry, offering } = findCourseEntry(schedule.entries, offeringById, courseId);
    if (!offering.isPublished || String(offering.term) !== String(term._id)) {
      throw new ConflictError(`${offering.course.code} is no longer published for this term. Groups cannot be assigned until it is published again.`);
    }
    const required = requiredSlotTypes(offering);
    const updated = { ...entry };
    for (const [type, slotId] of Object.entries(slots)) {
      if (!required.includes(type)) throw new BadRequestError(`${offering.course.code} does not have ${type} groups.`);
      const slot = offering.slots.find((item) => String(item._id) === slotId && item.type === type);
      if (!slot) throw new NotFoundError(`This ${type} group no longer exists. Reload the groups for ${offering.course.code}.`);
      if (String(entry[`${type}Slot`]) !== slotId && slot.assignedCount >= slot.capacity) {
        throw new ConflictError(`${offering.course.code} ${type} group ${slot.groupNumber} is full. Choose another group.`);
      }
      updated[`${type}Slot`] = slot._id;
    }
    const entries = schedule.entries.map((item) => (item === entry ? updated : item));
    // Each chosen group must not overlap any other assigned group, including the other chosen ones.
    const changedTypes = Object.keys(slots);
    for (const type of changedTypes) {
      const slot = offering.slots.find((item) => String(item._id) === slots[type]);
      const others = otherMeetings(entries, offeringById, offering._id, [type]);
      const clashes = clashesFor(slot, others);
      if (clashes.length) {
        throw new ConflictError(`${offering.course.code} ${type} group ${slot.groupNumber} overlaps ${clashes.join(', ')}. Choose a different group.`);
      }
    }
    return entries;
  });
}

// #78
export async function removeSlot(studentId, courseId, type, expectedVersion, actor) {
  return saveEntries(studentId, actor, expectedVersion, async ({ schedule, session }) => {
    const offeringById = await loadOfferings(schedule.entries, session);
    const { entry, offering } = findCourseEntry(schedule.entries, offeringById, courseId);
    if (!entry[`${type}Slot`]) throw new ConflictError(`${offering.course.code} has no ${type} group assigned. Reload the draft.`);
    const updated = { ...entry };
    delete updated[`${type}Slot`];
    return schedule.entries.map((item) => (item === entry ? updated : item));
  });
}
