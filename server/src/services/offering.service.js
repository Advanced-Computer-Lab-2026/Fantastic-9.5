// #22 create an offering and its slots, #23 view offerings, #25 update, #26 delete, #27 publish.
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { CONTACT_HOURS_PER_SESSION } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

const COURSE_FIELDS = 'code name creditHours type curriculum offeringSeasons prerequisites lectureHours tutorialHours labHours';

const timeLabel = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sameGroup = (a, b) => a.major === b.major && Number(a.semester) === Number(b.semester);

// remainingCapacity is derived, never stored.
function present(offering) {
  return {
    ...offering,
    slots: offering.slots.map((slot) => ({ ...slot, remainingCapacity: slot.capacity - slot.assignedCount })),
  };
}

async function loadOffering(id) {
  const offering = await CourseOffering.findById(id)
    .populate('course', COURSE_FIELDS)
    .populate('term', 'academicYear season')
    .lean();
  if (!offering?.course || !offering.term) {
    throw new NotFoundError('This course offering no longer exists. Return to the offerings list.');
  }
  return offering;
}

// Contact hours per slot type for the course; courses without a breakdown (languages) run lectures only.
function requiredHours(course) {
  const { lectureHours = 0, tutorialHours = 0, labHours = 0 } = course;
  if (lectureHours + tutorialHours + labHours === 0) return { lecture: course.creditHours, tutorial: 0, lab: 0 };
  return { lecture: lectureHours, tutorial: tutorialHours, lab: labHours };
}

const sessionsRequired = (hours) => Math.ceil(hours / CONTACT_HOURS_PER_SESSION);

function assertSessionCount(course, type, sessions) {
  const hours = requiredHours(course)[type];
  if (!hours) {
    throw new BadRequestError(`${course.code} has no ${type} hours in the curriculum, so it cannot have a ${type} group.`);
  }
  const expected = sessionsRequired(hours);
  if (sessions.length !== expected) {
    throw new BadRequestError(`A ${type} group for ${course.code} needs ${expected} weekly session${expected === 1 ? '' : 's'} (${hours} contact hours); you entered ${sessions.length}.`);
  }
}

function assertSlotsMatchCourse(course, slots) {
  const keys = new Set();
  for (const slot of slots) {
    const key = `${slot.type}-${slot.groupNumber}`;
    if (keys.has(key)) throw new BadRequestError(`Group ${slot.groupNumber} appears twice for ${slot.type}. Each group number can be used once per type.`);
    keys.add(key);
    assertSessionCount(course, slot.type, slot.sessions);
  }
  const hours = requiredHours(course);
  for (const type of Object.keys(hours)) {
    if (hours[type] && !slots.some((slot) => slot.type === type)) {
      throw new BadRequestError(`${course.code} needs at least one ${type} group (${hours[type]} contact hours).`);
    }
  }
}

function resolveEligibleGroups(course, requested) {
  if (!requested?.length) return course.curriculum.map(({ major, semester }) => ({ major, semester }));
  const outside = requested.find((group) => !course.curriculum.some((item) => sameGroup(item, group)));
  if (outside) {
    throw new BadRequestError(`${course.code} is not part of the ${outside.major} semester ${outside.semester} curriculum, so that group cannot be eligible.`);
  }
  return requested;
}

function assertTermSeason(course, term) {
  if (!course.offeringSeasons.includes(term.season)) {
    throw new BadRequestError(`${course.code} is only offered in ${course.offeringSeasons.join(' or ')}, not in the ${term.season} term.`);
  }
}

// A room cannot host two meetings at once. `candidates` are [{ label, sessions }].
async function assertNoRoomClash(termId, candidates, { ignoreOfferingId, ignoreSlotId } = {}) {
  const others = await CourseOffering.find({ term: termId, ...(ignoreOfferingId && { _id: { $ne: ignoreOfferingId } }) })
    .select('course slots').populate('course', 'code').lean();
  const flatten = (label, sessions) => sessions.map((session) => ({ label, ...session }));

  const existing = others.flatMap((offering) => offering.slots.flatMap((slot) => flatten(
    `${offering.course?.code ?? 'another course'} ${slot.type} group ${slot.groupNumber}`, slot.sessions)));
  const sameOffering = ignoreOfferingId
    ? await CourseOffering.findById(ignoreOfferingId).select('course slots').populate('course', 'code').lean()
    : null;
  if (sameOffering) {
    for (const slot of sameOffering.slots) {
      if (String(slot._id) === String(ignoreSlotId)) continue;
      existing.push(...flatten(`${sameOffering.course?.code ?? 'this course'} ${slot.type} group ${slot.groupNumber}`, slot.sessions));
    }
  }

  const proposed = candidates.flatMap(({ label, sessions }) => flatten(label, sessions));
  const overlaps = (a, b) => a.day === b.day && a.room === b.room && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
  proposed.forEach((session, index) => {
    const clash = [...existing, ...proposed.slice(index + 1)].find((other) => overlaps(session, other));
    if (clash) {
      throw new ConflictError(`Room ${session.room} is already booked on ${session.day} ${timeLabel(clash.startMinute)}–${timeLabel(clash.endMinute)} for ${clash.label}. Choose another room or time for ${session.label}.`);
    }
  });
}

const slotLabel = (slot) => `${slot.type} group ${slot.groupNumber}`;

export async function listOfferings({ termId, publication, search }) {
  const query = {};
  if (termId) query.term = termId;
  if (publication === 'published') query.isPublished = true;
  if (publication === 'unpublished') query.isPublished = false;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const courses = await Course.find({ $or: [{ code: pattern }, { name: pattern }] }).select('_id').lean();
    query.course = { $in: courses.map((course) => course._id) };
  }
  const offerings = await CourseOffering.find(query)
    .populate('course', 'code name creditHours type curriculum')
    .populate('term', 'academicYear season')
    .lean();
  return offerings
    .filter((offering) => offering.course && offering.term) // skip orphans whose course or term was removed
    .sort((a, b) => a.course.code.localeCompare(b.course.code))
    .map(present);
}

// What a new offering of this course must contain, so the create form can scaffold its groups.
export async function getCourseRequirements(courseId) {
  const course = await Course.findById(courseId).select(COURSE_FIELDS).lean();
  if (!course) throw new NotFoundError('That course is not in the catalogue. Refresh the course list and choose again.');
  const hours = requiredHours(course);
  return {
    course: { _id: course._id, code: course.code, name: course.name, creditHours: course.creditHours, type: course.type },
    offeringSeasons: course.offeringSeasons,
    eligibleGroups: course.curriculum.map(({ major, semester }) => ({ major, semester })),
    slotTypes: Object.entries(hours).filter(([, contactHours]) => contactHours > 0)
      .map(([type, contactHours]) => ({ type, contactHours, sessions: sessionsRequired(contactHours) })),
  };
}

export async function getOffering(id) {
  return present(await loadOffering(id));
}

export async function createOffering(input) {
  const [course, term] = await Promise.all([
    Course.findById(input.courseId).select(COURSE_FIELDS).lean(),
    AcademicTerm.findById(input.termId).select('academicYear season').lean(),
  ]);
  if (!course) throw new NotFoundError('That course is not in the catalogue. Refresh the course list and choose again.');
  if (!term) throw new NotFoundError('That academic term no longer exists. Refresh the term list and choose again.');

  assertTermSeason(course, term);
  if (await CourseOffering.exists({ course: course._id, term: term._id })) {
    throw new ConflictError(`${course.code} already has an offering in ${term.academicYear} ${term.season}. Open it from the offerings list to change it.`);
  }
  const eligibleGroups = resolveEligibleGroups(course, input.eligibleGroups);
  assertSlotsMatchCourse(course, input.slots);
  if (input.isPublished && input.instructors.length === 0) {
    throw new BadRequestError('Assign at least one instructor before publishing the offering.');
  }
  await assertNoRoomClash(term._id, input.slots.map((slot) => ({ label: `${course.code} ${slotLabel(slot)}`, sessions: slot.sessions })));

  const created = await CourseOffering.create({
    course: course._id,
    term: term._id,
    instructors: input.instructors,
    eligibleGroups,
    isPublished: input.isPublished,
    // Seats start empty; assignedCount is only ever changed by the atomic assignment update.
    slots: input.slots.map((slot) => ({ ...slot, assignedCount: 0 })),
  });
  return getOffering(created._id);
}

export async function updateOffering(id, input) {
  const offering = await loadOffering(id);
  const $set = {};
  if (input.instructors) {
    if (offering.isPublished && input.instructors.length === 0) {
      throw new BadRequestError('A published offering needs at least one instructor. Unpublish it first or keep an instructor.');
    }
    $set.instructors = input.instructors;
  }
  if (input.eligibleGroups) $set.eligibleGroups = resolveEligibleGroups(offering.course, input.eligibleGroups);
  await CourseOffering.updateOne({ _id: id }, { $set }, { runValidators: true });
  return getOffering(id);
}

// Schedules and templates that point at the offering or one of its slots.
async function countDependencies(offeringId, slotId) {
  const entryFilter = slotId
    ? { $or: ['lectureSlot', 'tutorialSlot', 'labSlot'].map((field) => ({ [`entries.${field}`]: slotId })) }
    : { 'entries.offering': offeringId };
  const [schedules, templates] = await Promise.all([Schedule.exists(entryFilter), ScheduleTemplate.exists(entryFilter)]);
  return Boolean(schedules || templates);
}

export async function setPublication(id, isPublished) {
  const offering = await loadOffering(id);
  if (offering.isPublished === isPublished) return present(offering);

  if (isPublished) {
    if (offering.instructors.length === 0) throw new BadRequestError('Assign at least one instructor before publishing the offering.');
    if (offering.slots.length === 0) throw new BadRequestError('Add at least one group before publishing the offering.');
  } else {
    const seated = offering.slots.reduce((total, slot) => total + slot.assignedCount, 0);
    if (seated > 0) {
      throw new ConflictError(`${offering.course.code} cannot be unpublished: ${seated} student${seated === 1 ? ' is' : 's are'} assigned to its groups.`);
    }
    if (await countDependencies(id)) {
      throw new ConflictError(`${offering.course.code} cannot be unpublished: schedules or templates still use it.`);
    }
  }
  await CourseOffering.updateOne({ _id: id }, { $set: { isPublished } });
  return getOffering(id);
}

// Only assigned students block a deletion. Templates that used the offering or slot are cleaned up
// in the same transaction and unpublished, since they no longer describe a complete schedule.
const SLOT_FIELDS = ['lectureSlot', 'tutorialSlot', 'labSlot'];

export async function deleteOffering(id) {
  const offering = await loadOffering(id);
  const seated = offering.slots.reduce((total, slot) => total + slot.assignedCount, 0);
  if (seated > 0) {
    throw new ConflictError(`${offering.course.code} cannot be deleted: ${seated} student${seated === 1 ? ' is' : 's are'} still assigned to its groups. Move or remove those assignments first.`);
  }
  await mongoose.connection.transaction(async (session) => {
    const deleted = await CourseOffering.deleteOne({ _id: id, slots: { $not: { $elemMatch: { assignedCount: { $gt: 0 } } } } }, { session });
    if (deleted.deletedCount === 0) {
      throw new ConflictError('Students were assigned to this offering while you were deleting it. Refresh and try again.');
    }
    await ScheduleTemplate.updateMany({ 'entries.offering': id },
      { $pull: { entries: { offering: id } }, $set: { isPublished: false } }, { session });
  });
  return { id };
}

export async function addSlot(offeringId, input) {
  const offering = await loadOffering(offeringId);
  assertSessionCount(offering.course, input.type, input.sessions);
  await assertNoRoomClash(offering.term._id, [{ label: `${offering.course.code} ${slotLabel(input)}`, sessions: input.sessions }],
    { ignoreOfferingId: offeringId });

  const result = await CourseOffering.updateOne(
    { _id: offeringId, slots: { $not: { $elemMatch: { type: input.type, groupNumber: input.groupNumber } } } },
    { $push: { slots: { ...input, assignedCount: 0, _id: new mongoose.Types.ObjectId() } } },
  );
  if (result.matchedCount === 0) {
    throw new ConflictError(`${offering.course.code} already has ${slotLabel(input)}. Choose another group number.`);
  }
  return getOffering(offeringId);
}

export async function updateSlot(offeringId, slotId, input) {
  const offering = await loadOffering(offeringId);
  const slot = offering.slots.find((item) => String(item._id) === slotId);
  if (!slot) throw new NotFoundError('This group no longer exists. Refresh the offering.');
  if (input.capacity < slot.assignedCount) {
    throw new ConflictError(`Maximum capacity cannot be lower than the ${slot.assignedCount} students already assigned to this group.`);
  }
  assertSessionCount(offering.course, slot.type, input.sessions);
  await assertNoRoomClash(offering.term._id, [{ label: `${offering.course.code} ${slotLabel(slot)}`, sessions: input.sessions }],
    { ignoreOfferingId: offeringId, ignoreSlotId: slotId });

  // Filtering on assignedCount keeps this safe against a seat being taken at the same moment.
  const result = await CourseOffering.updateOne(
    { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $lte: input.capacity } } } },
    { $set: { 'slots.$.capacity': input.capacity, 'slots.$.sessions': input.sessions } },
  );
  if (result.matchedCount === 0) {
    throw new ConflictError('Students were assigned to this group while you were editing. Refresh the offering and try again.');
  }
  return getOffering(offeringId);
}

export async function deleteSlot(offeringId, slotId) {
  const offering = await loadOffering(offeringId);
  const slot = offering.slots.find((item) => String(item._id) === slotId);
  if (!slot) throw new NotFoundError('This group no longer exists. Refresh the offering.');
  if (slot.assignedCount > 0) {
    throw new ConflictError(`This ${slotLabel(slot)} cannot be deleted: ${slot.assignedCount} student${slot.assignedCount === 1 ? ' is' : 's are'} still assigned. Move or remove those assignments first.`);
  }

  // An offering missing a required group type can't be scheduled, so it drops back to unpublished.
  const hours = requiredHours(offering.course);
  const remaining = offering.slots.filter((item) => String(item._id) !== slotId);
  const incomplete = Object.keys(hours).some((type) => hours[type] && !remaining.some((item) => item.type === type));

  await mongoose.connection.transaction(async (session) => {
    const result = await CourseOffering.updateOne(
      { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: 0 } } },
      { $pull: { slots: { _id: slotId } }, ...(incomplete && { $set: { isPublished: false } }) },
      { session },
    );
    if (result.matchedCount === 0) {
      throw new ConflictError('Students were assigned to this group while you were editing. Refresh the offering and try again.');
    }
    for (const field of SLOT_FIELDS) {
      await ScheduleTemplate.updateMany({ [`entries.${field}`]: slotId },
        { $unset: { [`entries.$[entry].${field}`]: '' }, $set: { isPublished: false } },
        { session, arrayFilters: [{ [`entry.${field}`]: slotId }] });
    }
  });
  return getOffering(offeringId);
}
