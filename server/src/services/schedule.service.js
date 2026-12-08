// #30 assignment of published standard groups. Other schedule stories remain separate.
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { SLOT_TYPES, WEEK_DAYS } from '../constants/academicRules.js';
import { requiredSlotTypes, validateScheduleEntries } from '../utils/scheduleEntries.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { announceFreedSeats } from '../utils/seatEvents.js';

function requireCoordinator(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can assign standard groups.');
}

async function findStudent(studentId, session = null) {
  const profile = await StudentProfile.findOne({ user: studentId }).session(session).lean();
  const user = await User.findOne({ _id: studentId, role: 'student' }).session(session)
    .select('fullName email isActive').lean();
  if (!profile || !user) throw new NotFoundError('This student no longer exists. Return to the student directory.');
  if (profile.studentType !== 'normal') throw new BadRequestError('Standard groups can only be assigned to normal students.');
  if (!user.isActive || profile.enrollmentStatus !== 'active') {
    throw new ConflictError('This student must have an active account and enrollment before group assignment.');
  }
  return { profile, user };
}

function seats(entries) {
  const result = new Map();
  for (const entry of entries ?? []) for (const type of SLOT_TYPES) {
    const slot = entry[`${type}Slot`];
    if (slot) result.set(`${entry.offering}:${slot}`, { offering: String(entry.offering), slot: String(slot) });
  }
  return result;
}

async function findOfferings(ids, session = null) {
  return CourseOffering.find({ _id: { $in: ids } }).session(session)
    .populate({ path: 'course', model: Course, select: 'code name creditHours lectureHours tutorialHours labHours' }).lean();
}

export async function getGroupAssignmentOptions(studentId, termId, actor) {
  requireCoordinator(actor);
  const { profile, user } = await findStudent(studentId);
  const terms = await AcademicTerm.find().sort({ termStartDate: -1 })
    .select('academicYear season termStartDate termEndDate').lean();
  const now = new Date();
  const term = termId ? terms.find((item) => String(item._id) === termId)
    : terms.find((item) => item.termStartDate <= now && item.termEndDate >= now)
      ?? terms.filter((item) => item.termStartDate > now).at(-1) ?? terms[0];
  if (termId && !term) throw new NotFoundError('This academic term no longer exists. Choose another term.');
  const student = { userId: studentId, fullName: user.fullName, email: user.email,
    studentId: profile.studentId, major: profile.major, semester: profile.currentSemester };
  if (!term) return { student, terms, term: null, templates: [], currentAssignment: null, weekDays: WEEK_DAYS };
  const schedule = await Schedule.findOne({ student: studentId, term: term._id }).lean();
  const templates = await ScheduleTemplate.find({ term: term._id, major: profile.major,
    semester: profile.currentSemester, isPublished: true }).sort({ groupNumber: 1 }).lean();
  const offerings = await findOfferings([...new Set(templates.flatMap((item) => item.entries.map((entry) => String(entry.offering))))]);
  const currentSeats = seats(schedule?.entries);
  const groups = templates.map((template) => {
    let assignmentError = '';
    try { validateScheduleEntries(template.entries, offerings, template); }
    catch (error) {
      if (!(error instanceof BadRequestError || error instanceof ConflictError)) throw error;
      assignmentError = error.message;
    }
    const selectedOfferings = offerings.filter((item) => template.entries.some((entry) => String(entry.offering) === String(item._id)))
      .map((item) => ({ ...item, requiredSlotTypes: item.course ? requiredSlotTypes(item) : [],
        slots: item.slots.map((slot) => ({ ...slot,
          remainingCapacity: slot.capacity - slot.assignedCount + (currentSeats.has(`${item._id}:${slot._id}`) ? 1 : 0),
        })),
      }));
    const full = [...seats(template.entries).values()].some(({ offering, slot }) => {
      const selected = selectedOfferings.find((item) => String(item._id) === offering)?.slots.find((item) => String(item._id) === slot);
      return !selected || selected.remainingCapacity <= 0;
    });
    return { ...template, offerings: selectedOfferings, assignmentError: assignmentError || (full ? 'A required group is full. Choose another template or ask an Administrator to adjust capacity.' : '') };
  });
  const currentTemplate = schedule?.template ? await ScheduleTemplate.findById(schedule.template).lean() : null;
  return { student, terms, term: String(term._id), templates: groups, weekDays: WEEK_DAYS,
    currentAssignment: schedule ? { template: schedule.template, groupNumber: currentTemplate?.groupNumber ?? null,
      version: schedule.__v ?? 0, processedAt: schedule.processedAt } : null };
}

function versionFilter(version) {
  return version === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: version };
}

export async function assignStandardGroup(studentId, input, actor) {
  requireCoordinator(actor);
  let released = [];
  try {
    const result = await mongoose.connection.transaction(async (session) => {
      const { profile } = await findStudent(studentId, session);
      // Serialize all assignments for this student, including first-time assignments.
      await StudentProfile.updateOne({ _id: profile._id }, { $inc: { __v: 1 } }, { session });
      const template = await ScheduleTemplate.findById(input.template).session(session).lean();
      if (!template) throw new NotFoundError('This template no longer exists. Reload the available groups.');
      if (!template.isPublished) throw new ConflictError('This template is not published. Choose a published group.');
      if (String(template.term) !== input.term || template.major !== profile.major || template.semester !== profile.currentSemester) {
        throw new BadRequestError('Choose a group for this term and the student’s major and current semester.');
      }
      if ((template.__v ?? 0) !== input.expectedTemplateVersion) {
        throw new ConflictError('This template changed after preview. Reload the groups before assigning.');
      }
      if (!await AcademicTerm.exists({ _id: input.term }).session(session)) throw new NotFoundError('This academic term no longer exists.');
      const current = await Schedule.findOne({ student: studentId, term: input.term }).session(session).lean();
      if ((current ? current.__v ?? 0 : null) !== input.expectedScheduleVersion) {
        throw new ConflictError('This student’s assignment changed. Reload the groups before saving again.');
      }
      const offerings = await findOfferings(template.entries.map((entry) => entry.offering), session);
      validateScheduleEntries(template.entries, offerings, template);
      // Version write protects the snapshot against concurrent template edits/unpublishing.
      const locked = await ScheduleTemplate.findOneAndUpdate({ _id: template._id, isPublished: true,
        ...versionFilter(input.expectedTemplateVersion) }, { $inc: { __v: 1 } }, { session, new: true });
      if (!locked) throw new ConflictError('This template changed. Reload the available groups.');
      const previous = seats(current?.entries);
      const next = seats(template.entries);
      released = [...previous].filter(([key]) => !next.has(key)).map(([, seat]) => seat);
      for (const [key, { offering, slot }] of previous) if (!next.has(key)) {
        const result = await CourseOffering.updateOne({ _id: offering,
          slots: { $elemMatch: { _id: slot, assignedCount: { $gte: 1 } } } },
        { $inc: { 'slots.$.assignedCount': -1 } }, { session });
        if (result.modifiedCount !== 1) throw new ConflictError('An existing seat reservation could not be released. Ask an Administrator to check the offering.');
      }
      for (const [key, { offering, slot }] of next) if (!previous.has(key)) {
        const selected = offerings.find((item) => String(item._id) === offering).slots.find((item) => String(item._id) === slot);
        const result = await CourseOffering.updateOne({ _id: offering, isPublished: true,
          slots: { $elemMatch: { _id: slot, capacity: selected.capacity, assignedCount: { $lt: selected.capacity } } } },
        { $inc: { 'slots.$.assignedCount': 1 } }, { session });
        if (result.modifiedCount !== 1) throw new ConflictError('A required group is now full or unavailable. Reload the groups and choose another template.');
      }
      const now = new Date();
      const values = { template: template._id, entries: template.entries, processedAt: now,
        processedBy: actor.id, lastUpdatedBy: actor.id, readyForReviewAt: null, readyForReviewBy: null };
      let schedule;
      if (current) {
        schedule = await Schedule.findOneAndUpdate({ _id: current._id, ...versionFilter(input.expectedScheduleVersion) },
          { $set: values, $inc: { __v: 1 } }, { session, new: true, runValidators: true });
        if (!schedule) throw new ConflictError('This student’s assignment changed. Reload the groups before saving again.');
      } else {
        [schedule] = await Schedule.create([{ student: studentId, term: input.term, ...values }], { session });
      }
      await StudentProfile.updateOne({ _id: profile._id }, { $set: { studyGroup: template.groupNumber } }, { session });
      return { schedule, groupNumber: template.groupNumber };
    });
    announceFreedSeats(released);
    return result;
  } catch (error) {
    if (error.code === 11000) throw new ConflictError('This student already has an assignment for the term. Reload the groups.');
    throw error;
  }
}
