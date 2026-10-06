// #28 creation. #29 updates will be implemented separately.
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { MAJORS, MIN_SEMESTER, MAX_SEMESTER, SLOT_TYPES, WEEK_DAYS } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

function requireCoordinator(actor) {
  if (actor?.role !== 'coordinator') {
    throw new ForbiddenError('Only Coordinators can create standard schedule templates.');
  }
}

function requiredSlotTypes(offering) {
  // Language courses have no contact-hour breakdown; use their available slot types.
  const hasBreakdown = SLOT_TYPES.some((type) => offering.course[`${type}Hours`] > 0);
  return SLOT_TYPES.filter((type) => hasBreakdown
    ? offering.course[`${type}Hours`] > 0
    : offering.slots.some((slot) => slot.type === type));
}

async function findOfferings(filter) {
  return CourseOffering.find(filter)
    .populate({ path: 'course', model: Course, select: 'code name creditHours lectureHours tutorialHours labHours' })
    .lean();
}

export async function getTemplateOptions(scope, actor) {
  requireCoordinator(actor);
  const terms = await AcademicTerm.find().sort({ termStartDate: -1 })
    .select('academicYear season').lean();
  let offerings = [];
  if (scope.term) {
    if (!terms.some((term) => String(term._id) === scope.term)) {
      throw new NotFoundError('This academic term no longer exists. Choose another term.');
    }
    const records = await findOfferings({
      term: scope.term, isPublished: true,
      eligibleGroups: { $elemMatch: { major: scope.major, semester: scope.semester } },
    });
    offerings = records.filter((offering) => offering.course).map((offering) => ({
      ...offering,
      requiredSlotTypes: requiredSlotTypes(offering),
      slots: offering.slots.map((slot) => ({
        ...slot, remainingCapacity: slot.capacity - slot.assignedCount,
      })),
    })).sort((a, b) => a.course.code.localeCompare(b.course.code));
  }
  return {
    terms, offerings, majors: MAJORS,
    semesters: Array.from({ length: MAX_SEMESTER - MIN_SEMESTER + 1 }, (_, i) => MIN_SEMESTER + i),
    weekDays: WEEK_DAYS,
  };
}

function validateEntries(entries, offerings, scope) {
  const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const meetings = [];
  const courses = new Set();
  for (const entry of entries) {
    const offering = byId.get(entry.offering);
    if (!offering?.course || String(offering.term) !== scope.term || !offering.isPublished) {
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
      const slot = offering.slots.find((item) => String(item._id) === slotId && item.type === type);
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

export async function createTemplate(input, actor) {
  requireCoordinator(actor);
  const { term, major, semester, groupNumber, entries } = input;
  if (!await AcademicTerm.exists({ _id: term })) {
    throw new NotFoundError('This academic term no longer exists. Choose another term.');
  }
  const group = { term, major, semester, groupNumber };
  if (await ScheduleTemplate.exists(group)) {
    throw new ConflictError('A template already exists for this term, major, semester and study group. Choose another study group.');
  }
  const offerings = await findOfferings({ _id: { $in: entries.map((entry) => entry.offering) } });
  validateEntries(entries, offerings, input);
  // Templates define groups; they do not assign students or reserve seats (#30).
  // Save as a draft for the later publishing/assignment workflow.
  try {
    return await ScheduleTemplate.create({ ...group, entries, isPublished: false });
  } catch (error) {
    // The compound unique index also protects simultaneous submissions.
    if (error.code === 11000) {
      throw new ConflictError('A template already exists for this term, major, semester and study group. Choose another study group.');
    }
    throw error;
  }
}
