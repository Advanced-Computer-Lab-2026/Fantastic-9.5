// Shared rules for schedule templates (#28–#30): which offerings can be used and what a set of chosen
// groups looks like on the week.

// Groups of one session type that actually meet.
export const usableSlots = (offering, type) => offering.slots.filter((slot) => slot.type === type && slot.sessions.length > 0);

// An offering can be put in a template when it is still offered and every required session type has a group.
export function isUsable(offering) {
  return offering.isAvailable !== false && offering.requiredSlotTypes.length > 0
    && offering.requiredSlotTypes.every((type) => usableSlots(offering, type).length > 0);
}

// Weekly meetings of a template's chosen groups ({ offering, lectureSlot, tutorialSlot, labSlot } entries).
export function templateMeetings(offerings, entries) {
  return entries.flatMap((entry) => {
    const offering = offerings.find((item) => item._id === entry.offering);
    if (!offering) return [];
    return offering.requiredSlotTypes.flatMap((type) => {
      const slot = offering.slots.find((item) => item._id === entry[`${type}Slot`]);
      return (slot?.sessions ?? []).map((session, index) => ({
        ...session, code: offering.course.code, name: offering.course.name, type,
        groupNumber: slot.groupNumber, key: `${offering._id}-${slot._id}-${index}`,
      }));
    });
  });
}

export const meetingsClash = (meetings) => meetings.some((meeting, i) => meetings.slice(i + 1).some((other) =>
  meeting.day === other.day && meeting.startMinute < other.endMinute && other.startMinute < meeting.endMinute));
