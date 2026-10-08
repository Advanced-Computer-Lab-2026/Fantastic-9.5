import { courseOfferings, calculateRemainingCapacity, selectedTerm } from "../data/courseOfferings.js";

const requiredSlotFields = [
  "type",
  "groupNumber",
  "day",
  "startTime",
  "endTime",
  "room",
  "maximumCapacity",
  "assignedStudentCount",
];

function validateSlot(slot) {
  const missing = requiredSlotFields.filter((field) => slot[field] === undefined || slot[field] === null || slot[field] === "");
  if (missing.length) throw new Error(`Slot is missing: ${missing.join(", ")}`);
  if (!["Lecture", "Tutorial", "Lab"].includes(slot.type)) throw new Error("Slot type must be Lecture, Tutorial, or Lab");
  if (slot.startTime >= slot.endTime) throw new Error("Slot end time must be after start time");
  if (slot.maximumCapacity < 0 || slot.assignedStudentCount < 0 || slot.assignedStudentCount > slot.maximumCapacity) {
    throw new Error("Assigned-student count must be between zero and maximum capacity");
  }
}

function timeRangesOverlap(firstSlot, secondSlot) {
  return firstSlot.startTime < secondSlot.endTime && secondSlot.startTime < firstSlot.endTime;
}

function validateNoTimetableConflict(candidateSlot, offeringId, slotIndex) {
  if (!candidateSlot.day || !candidateSlot.room || !candidateSlot.startTime || !candidateSlot.endTime) return;
  courseOfferings.forEach((offering) => {
    offering.slots.forEach((slot, index) => {
      if (offering.id === offeringId && index === slotIndex) return;
      if (slot.day === candidateSlot.day && slot.room === candidateSlot.room && timeRangesOverlap(slot, candidateSlot)) {
        throw new Error(`Timetable conflict: ${candidateSlot.room} is already booked on ${candidateSlot.day} from ${slot.startTime} to ${slot.endTime}`);
      }
    });
  });
}

export function listCourseOfferings(query = {}) {
  return courseOfferings.filter((offering) => {
    if (query.academicYear && offering.academicYear !== query.academicYear) return false;
    if (query.term && offering.term !== query.term) return false;
    if (query.publicationStatus && offering.publicationStatus !== query.publicationStatus) return false;
    if (query.courseCode && offering.course.code.toLowerCase() !== query.courseCode.toLowerCase()) return false;
    return true;
  });
}

export function listPublishedCourseOfferings(query = {}) {
  return listCourseOfferings({ ...query, publicationStatus: "published" });
}

export function getCourseOffering(id) {
  const offering = courseOfferings.find((item) => item.id === id);
  if (!offering) throw new Error("Course offering not found");
  return offering;
}

export function createCourseOffering(input) {
  if (!input?.course?.code || !input?.course?.name) throw new Error("Course code and name are required");
  if (!input.academicYear || !input.term) throw new Error("Academic year and term are required");
  if (!Array.isArray(input.slots) || input.slots.length === 0) throw new Error("At least one slot is required");
  input.slots.forEach(validateSlot);
  input.slots.forEach((slot, index) => validateNoTimetableConflict(slot, null, index));

  const slots = input.slots.map((slot) => ({
    ...slot,
    remainingCapacity: calculateRemainingCapacity(slot),
  }));
  const id = `${input.academicYear.replace("/", "-")}-${input.term.toLowerCase()}-${input.course.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  if (courseOfferings.some((offering) => offering.id === id)) throw new Error("Course offering already exists for this term");

  const offering = {
    id,
    course: { ...input.course, prerequisites: input.course.prerequisites || [] },
    academicYear: input.academicYear,
    term: input.term,
    assignedInstructors: input.assignedInstructors || [],
    eligibleMajors: input.eligibleMajors || [],
    eligibleSemesters: input.eligibleSemesters || [],
    publicationStatus: input.publicationStatus || "unpublished",
    slots,
  };
  courseOfferings.push(offering);
  return offering;
}

export function updateCourseOffering(id, input) {
  const offering = getCourseOffering(id);
  const allowedFields = ["academicYear", "term", "assignedInstructors", "eligibleMajors", "eligibleSemesters", "publicationStatus"];
  const updates = Object.fromEntries(Object.entries(input || {}).filter(([key]) => allowedFields.includes(key)));

  if (updates.academicYear !== undefined && !updates.academicYear) throw new Error("Academic year cannot be empty");
  if (updates.term !== undefined && !updates.term) throw new Error("Term cannot be empty");
  if (updates.publicationStatus !== undefined && !["published", "unpublished"].includes(updates.publicationStatus)) {
    throw new Error("Publication status must be published or unpublished");
  }
  if (updates.publicationStatus === "unpublished" && offering.publicationStatus === "published") {
    ensureNoActiveDependencies(offering);
  }
  ["assignedInstructors", "eligibleMajors", "eligibleSemesters"].forEach((field) => {
    if (updates[field] !== undefined && !Array.isArray(updates[field])) throw new Error(`${field} must be an array`);
  });

  const duplicate = courseOfferings.find((item) => item.id !== id && item.academicYear === (updates.academicYear || offering.academicYear) && item.term === (updates.term || offering.term) && item.course.code === offering.course.code);
  if (duplicate) throw new Error("Course offering already exists for this term");
  Object.assign(offering, updates);
  offering.slots = offering.slots.map((slot) => ({ ...slot, remainingCapacity: calculateRemainingCapacity(slot) }));
  return offering;
}

function ensureNoActiveDependencies(offering) {
  const assignedStudents = offering.slots.reduce((total, slot) => total + slot.assignedStudentCount, 0);
  if (assignedStudents > 0) {
    throw new Error(`Cannot unpublish ${offering.course.code}: ${assignedStudents} active student assignment(s) depend on this offering`);
  }
}

export function updateCourseOfferingPublication(id, publicationStatus) {
  if (!["published", "unpublished"].includes(publicationStatus)) {
    throw new Error("Publication status must be published or unpublished");
  }
  const offering = getCourseOffering(id);
  if (publicationStatus === "unpublished" && offering.publicationStatus === "published") {
    ensureNoActiveDependencies(offering);
  }
  offering.publicationStatus = publicationStatus;
  return offering;
}

export function updateCourseOfferingSlot(id, slotIndex, input) {
  const offering = getCourseOffering(id);
  const numericIndex = Number(slotIndex);
  if (!Number.isInteger(numericIndex) || numericIndex < 0 || numericIndex >= offering.slots.length) throw new Error("Slot not found");
  const currentSlot = offering.slots[numericIndex];
  const updatedSlot = { ...currentSlot, ...(input || {}) };
  validateSlot(updatedSlot);
  validateNoTimetableConflict(updatedSlot, id, numericIndex);
  offering.slots[numericIndex] = { ...updatedSlot, remainingCapacity: calculateRemainingCapacity(updatedSlot) };
  return offering;
}

function ensureNoAssignedStudents(slot, subject) {
  if (slot.assignedStudentCount > 0) {
    throw new Error(`Cannot delete ${subject}: ${slot.assignedStudentCount} student(s) are still assigned`);
  }
}

export function deleteCourseOffering(id) {
  const offering = getCourseOffering(id);
  offering.slots.forEach((slot) => ensureNoAssignedStudents(slot, `course offering ${offering.course.code}`));
  courseOfferings.splice(courseOfferings.indexOf(offering), 1);
  return offering;
}

export function deleteCourseOfferingSlot(id, slotIndex) {
  const offering = getCourseOffering(id);
  const numericIndex = Number(slotIndex);
  if (!Number.isInteger(numericIndex) || numericIndex < 0 || numericIndex >= offering.slots.length) throw new Error("Slot not found");
  const slot = offering.slots[numericIndex];
  ensureNoAssignedStudents(slot, `${slot.type} slot`);
  offering.slots.splice(numericIndex, 1);
  return offering;
}

export function buildOfferingReport(query = {}) {
  const offerings = listCourseOfferings(query);
  return {
    selectedTerm,
    generatedAt: new Date().toISOString(),
    validation: {
      publishedOfferings: offerings.filter((offering) => offering.publicationStatus === "published").length,
      unpublishedOfferings: offerings.filter((offering) => offering.publicationStatus !== "published").length,
      schedulableCourses: offerings.filter((offering) => offering.publicationStatus === "published").map((offering) => offering.course.code),
    },
    offerings,
  };
}
