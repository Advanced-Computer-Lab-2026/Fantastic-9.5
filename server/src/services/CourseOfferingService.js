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
  if (slot.maximumCapacity < 0 || slot.assignedStudentCount < 0 || slot.assignedStudentCount > slot.maximumCapacity) {
    throw new Error("Assigned-student count must be between zero and maximum capacity");
  }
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
