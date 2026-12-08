import { validateProjectCourses } from './bachelorProject.service.js';
// Advising schedule creation and course selection (#62, #63, #70, #71, #72, #73, #74).
// Slot assignment (#75-#78) and validation (#79) build on the helpers exported here.
import mongoose from 'mongoose';
import { AdvisorAssignment } from '../models/AdvisorAssignment.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { Schedule } from '../models/Schedule.js';
import { SchedulingPreference } from '../models/SchedulingPreference.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { CREDIT_HOUR_ALLOWANCES, PROBATION_ALLOWANCE_REDUCTION_RATE, PROBATION_GPA_THRESHOLD, SLOT_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { requiredSlotTypes } from '../utils/scheduleEntries.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { syncSeats } from './seatReservation.service.js';
import { announceFreedSeats } from '../utils/seatEvents.js';

async function loadStudent(studentId, actor, session = null) {
  if (!mongoose.isValidObjectId(studentId)) throw new BadRequestError('Choose a valid advising student.');
  if (!['advisor', 'coordinator'].includes(actor?.role)) throw new ForbiddenError('Only Advisors and Coordinators can build advising schedules.');
  const query = StudentProfile.findOne({ user: studentId, studentType: 'advising' });
  if (session) query.session(session);
  const profile = await query.lean();
  if (!profile) throw new NotFoundError('This advising student could not be found.');
  if (actor.role === 'advisor') {
    const assignment = await AdvisorAssignment.exists({ student: studentId, advisor: actor.id, endedAt: null }).session(session);
    if (!assignment) throw new ForbiddenError('You can build schedules only for students currently assigned to you.');
  }
  return profile;
}

export function allowanceFor(profile) {
  const standard = CREDIT_HOUR_ALLOWANCES.find(({ fromSemester, toSemester }) =>
    profile.currentSemester >= fromSemester && profile.currentSemester <= toSemester)?.hours ?? null;
  if (standard === null) return { standardHours: null, allowedHours: null };
  const onProbation = profile.academicStanding === 'probation' || (profile.gpa != null && profile.gpa >= PROBATION_GPA_THRESHOLD);
  return { standardHours: standard, allowedHours: onProbation ? Math.ceil(standard * (1 - PROBATION_ALLOWANCE_REDUCTION_RATE)) : standard };
}

export async function mandatoryIds(studentId, termId, session) {
  const recordsQuery = CourseRecord.find({ student: studentId }).select('course status');
  const removalsQuery = MandatoryCourseRemovalRequest.find({ student: studentId, term: termId, decision: 'approved' }).select('course');
  if (session) { recordsQuery.session(session); removalsQuery.session(session); }
  const [records, removals] = await Promise.all([recordsQuery.lean(), removalsQuery.lean()]);
  const states = new Map();
  for (const record of records) {
    const key = String(record.course);
    const state = states.get(key) ?? { passed: false, failed: false };
    state.passed ||= record.status === 'passed';
    state.failed ||= record.status === 'failed' || record.status === 'unattended';
    states.set(key, state);
  }
  const removed = new Set(removals.map((item) => String(item.course)));
  return new Set([...states].filter(([id, state]) => state.failed && !state.passed && !removed.has(id)).map(([id]) => id));
}

async function buildView(profile, term, schedule, session = null) {
  const [preference, mandatory, activeRequests] = await Promise.all([
    SchedulingPreference.findOne({ student: profile.user, term: term._id }).populate('items.course', 'code name').session(session).lean(),
    mandatoryIds(profile.user, term._id, session),
    ExtraHoursRequest.find({ student: profile.user, term: term._id, decision: 'approved', activatedAt: { $ne: null }, revokedAt: null }).select('totalHours').session(session).lean(),
  ]);
  const offeringsQuery = CourseOffering.find({ term: term._id, isPublished: true, 'eligibleGroups.major': profile.major })
    .populate('course', 'code name creditHours curriculum prerequisites offeringSeasons type');
  if (session) offeringsQuery.session(session);
  const offerings = (await offeringsQuery.lean()).filter((offering) =>
    offering.course && offering.course.offeringSeasons.includes(term.season)
      && offering.eligibleGroups.some((group) => group.major === profile.major && group.semester <= profile.currentSemester));
  const recordsQuery = CourseRecord.find({ student: profile.user }).select('course status');
  if (session) recordsQuery.session(session);
  const selectedOfferingsQuery = CourseOffering.find({ _id: { $in: (schedule?.entries ?? []).map((entry) => entry.offering) } })
    .populate('course', 'code name creditHours lectureHours tutorialHours labHours');
  if (session) selectedOfferingsQuery.session(session);
  const [records, selectedOfferings] = await Promise.all([recordsQuery.lean(), selectedOfferingsQuery.lean()]);
  const passed = new Set(records.filter((record) => record.status === 'passed').map((record) => String(record.course)));
  const current = new Set(records.filter((record) => record.status === 'current' && !passed.has(String(record.course))).map((record) => String(record.course)));
  const scheduledOfferingIds = new Set((schedule?.entries ?? []).map((entry) => String(entry.offering)));
  const extraHoursOfferingIds = new Set((schedule?.entries ?? []).filter((entry) => entry.extraHoursRequest)
    .map((entry) => String(entry.offering)));
  const byCourse = new Map(offerings.map((offering) => [String(offering.course._id), offering]));
  const selectedById = new Map(selectedOfferings.map((offering) => [String(offering._id), offering]));
  const selected = (schedule?.entries ?? []).map((entry) => {
    const offering = selectedById.get(String(entry.offering));
    if (!offering?.course) return null;
    const isMandatory = mandatory.has(String(offering.course._id));
    return { courseId: String(offering.course._id), offeringId: String(offering._id), code: offering.course.code,
      name: offering.course.name, creditHours: offering.course.creditHours, mandatory: isMandatory,
      // Mandatory courses leave only through the mandatory selection or an approved removal request;
      // extra-hours courses leave only through their request's reversal.
      removable: !isMandatory && !entry.extraHoursRequest,
      requiredSlotTypes: requiredSlotTypes(offering), slots: assignedSlots(entry, offering) };
  }).filter(Boolean);
  const selectedHours = selectedOfferings.reduce((sum, offering) => sum + (offering.course?.creditHours ?? 0), 0);
  const extraHours = activeRequests.reduce((sum, request) => sum + request.totalHours, 0);
  const { standardHours, allowedHours } = allowanceFor(profile);
  const eligibleCourses = offerings.filter((offering) => {
    const course = offering.course;
    const id = String(course._id);
    return !mandatory.has(id) && !passed.has(id) && !current.has(id) && !scheduledOfferingIds.has(String(offering._id))
      && (course.prerequisites ?? []).every((prerequisite) => passed.has(String(prerequisite)));
  }).map(({ _id, course }) => ({ courseId: String(course._id), offeringId: String(_id), code: course.code,
    name: course.name, creditHours: course.creditHours, recommendedSemester: course.curriculum.find((item) => item.major === profile.major)?.semester ?? null }));
  const mandatoryCourses = [...mandatory].flatMap((id) => {
    const offering = byCourse.get(id);
    const course = offering?.course;
    return course
      ? [{ courseId: id, offeringId: String(offering._id), code: course.code, name: course.name, creditHours: course.creditHours,
        selected: scheduledOfferingIds.has(String(offering._id)), extraHours: extraHoursOfferingIds.has(String(offering._id)) }] : [];
  }).sort((a, b) => a.code.localeCompare(b.code));
  return {
    student: { id: String(profile.user), major: profile.major, currentSemester: profile.currentSemester, academicStanding: profile.academicStanding, gpa: profile.gpa ?? null },
    term: { id: String(term._id), academicYear: term.academicYear, season: term.season },
    ...getWorkflow(profile, schedule),
    schedule: schedule ? { id: String(schedule._id), entries: selected, version: schedule.__v ?? 0, updatedAt: schedule.updatedAt,
      readyForReviewAt: schedule.readyForReviewAt ?? null, processedAt: schedule.processedAt ?? null } : null,
    preference: preference ? { items: preference.items, note: preference.note ?? '', updatedAt: preference.updatedAt } : null,
    mandatoryCourses, eligibleCourses,
    creditHours: { selected: selectedHours, standardAllowed: standardHours, allowed: allowedHours, extra: extraHours,
      remaining: allowedHours === null ? null : allowedHours + extraHours - selectedHours },
  };
}

// The lecture, tutorial and lab group assigned for one draft entry (null when unassigned).
function assignedSlots(entry, offering) {
  return Object.fromEntries(SLOT_TYPES.map((type) => {
    const slot = offering.slots.find((item) => String(item._id) === String(entry[`${type}Slot`]));
    return [type, slot ? { slotId: String(slot._id), groupNumber: slot.groupNumber, sessions: slot.sessions } : null];
  }));
}

export async function getContext(studentId, actor, session = null) {
  const profile = await loadStudent(studentId, actor, session);
  const term = await findCurrentTerm();
  if (!term) throw new ConflictError('No academic term is configured. Ask an Administrator to set up a term first.');
  const scheduleQuery = Schedule.findOne({ student: studentId, term: term._id });
  if (session) scheduleQuery.session(session);
  return { profile, term, schedule: await scheduleQuery.lean() };
}

export async function getDraft(studentId, actor, session = null) {
  const { profile, term, schedule } = await getContext(studentId, actor, session);
  return buildView(profile, term, schedule, session);
}

export async function createDraft(studentId, actor) {
  const { profile, term } = await getContext(studentId, actor);
  let schedule = await Schedule.findOne({ student: studentId, term: term._id }).lean();
  if (schedule) {
    if (schedule.readyForReviewAt || schedule.processedAt) throw new ConflictError('This schedule has moved beyond Draft and can no longer be edited here.');
  } else {
    try { [schedule] = await Schedule.create([{ student: studentId, term: term._id, template: null, entries: [], lastUpdatedBy: actor.id }]); }
    catch (error) {
      if (error.code !== 11000) throw error;
      schedule = await Schedule.findOne({ student: studentId, term: term._id }).lean();
    }
  }
  return buildView(profile, term, schedule);
}

// Runs one draft edit in a transaction: checks the draft version, applies `mutate`, then
// reserves and releases slot seats for whatever changed before saving the new entries.
export async function saveEntries(studentId, actor, expectedVersion, mutate) {
  const session = await mongoose.startSession();
  try {
    let result;
    let released = [];
    await session.withTransaction(async () => {
      const { profile, term, schedule: current } = await getContext(studentId, actor, session);
      if (!current) throw new ConflictError('Start a draft schedule before selecting courses.');
      if (current.readyForReviewAt || current.processedAt) throw new ConflictError('This schedule is no longer an editable draft.');
      if ((current.__v ?? 0) !== expectedVersion) throw new ConflictError('This draft changed in another session. Reload it and try again.');
      const mandatory = await mandatoryIds(studentId, term._id, session);
      const updatedEntries = await mutate({ profile, term, schedule: current, mandatory, session });
      if (current.bachelorProject) await validateProjectCourses(updatedEntries, profile, term._id, session);
      released = await syncSeats(current.entries, updatedEntries, session);
      const updated = await Schedule.findOneAndUpdate({ _id: current._id, __v: current.__v ?? 0, readyForReviewAt: null, processedAt: null },
        { $set: { entries: updatedEntries, lastUpdatedBy: actor.id }, $inc: { __v: 1 } }, { new: true, runValidators: true, session });
      if (!updated) throw new ConflictError('This draft changed in another session. Reload it and try again.');
      result = await buildView(profile, term, updated.toObject(), session);
    });
    announceFreedSeats(released);
    return result;
  } finally { await session.endSession(); }
}

function hoursForEntries(entries, offeringById) {
  return entries.reduce((sum, entry) => sum + (offeringById.get(String(entry.offering))?.course?.creditHours ?? 0), 0);
}

export async function selectMandatoryCourses(studentId, courseIds, expectedVersion, actor) {
  return saveEntries(studentId, actor, expectedVersion, async ({ profile, term, schedule, mandatory, session }) => {
    const ids = new Set(courseIds);
    if (ids.size !== courseIds.length) throw new BadRequestError('Select each mandatory course only once.');
    const offerings = await CourseOffering.find({ term: term._id, isPublished: true, course: { $in: courseIds } }).populate('course', 'creditHours').session(session).lean();
    const available = new Map(offerings.filter((item) => item.eligibleGroups.some((group) => group.major === profile.major && group.semester <= profile.currentSemester))
      .map((item) => [String(item.course._id), item]));
    if (courseIds.some((id) => !mandatory.has(id) || !available.has(id))) throw new BadRequestError('A selected course is no longer mandatory or has no published offering for this student and term. Reload the mandatory list.');
    const currentOfferings = await CourseOffering.find({ _id: { $in: schedule.entries.map((entry) => entry.offering) } }).select('course').session(session).lean();
    const retained = schedule.entries.filter((entry) => entry.extraHoursRequest
      || !mandatory.has(String(currentOfferings.find((offering) => String(offering._id) === String(entry.offering))?.course)));
    const retainedIds = new Set(retained.map((entry) => String(entry.offering)));
    // Keep the existing entry (and its assigned slots) for mandatory courses that stay selected.
    const additions = courseIds.filter((id) => !retainedIds.has(String(available.get(id)._id)))
      .map((id) => schedule.entries.find((entry) => String(entry.offering) === String(available.get(id)._id))
        ?? { offering: available.get(id)._id });
    const all = [...retained, ...additions];
    const allOfferings = await CourseOffering.find({ _id: { $in: all.map((entry) => entry.offering) } }).populate('course', 'creditHours').session(session).lean();
    const total = hoursForEntries(all, new Map(allOfferings.map((item) => [String(item._id), item])));
    const { allowedHours } = allowanceFor(profile);
    const active = await ExtraHoursRequest.find({ student: studentId, term: term._id, decision: 'approved', activatedAt: { $ne: null }, revokedAt: null }).select('totalHours').session(session).lean();
    const extra = active.reduce((sum, item) => sum + item.totalHours, 0);
    if (allowedHours !== null && total > allowedHours + extra) throw new BadRequestError('These mandatory courses exceed the available credit hours. Request and activate approved extra hours before selecting them.');
    return all;
  });
}

export async function addEligibleCourse(studentId, courseId, expectedVersion, actor) {
  return saveEntries(studentId, actor, expectedVersion, async ({ profile, term, schedule, mandatory, session }) => {
    const course = await Course.findById(courseId).populate('prerequisites', '_id').session(session).lean();
    if (!course) throw new NotFoundError('This course is no longer in the catalogue. Reload eligible courses.');
    const offering = await CourseOffering.findOne({ course: courseId, term: term._id, isPublished: true,
      eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } } }).session(session).lean();
    if (!offering || !course.offeringSeasons.includes(term.season) || mandatory.has(String(courseId))) throw new BadRequestError('This course is not an eligible non-mandatory course for the selected term. Reload eligible courses.');
    const records = await CourseRecord.find({ student: studentId }).select('course status').session(session).lean();
    const passed = new Set(records.filter((record) => record.status === 'passed').map((record) => String(record.course)));
    if (records.some((record) => String(record.course) === String(courseId) && record.status === 'current')
      || passed.has(String(courseId)) || course.prerequisites.some((item) => !passed.has(String(item._id)))) {
      throw new BadRequestError('This course is completed, currently in progress, or has unmet prerequisites. Refresh eligible courses.');
    }
    const existingOfferings = await CourseOffering.find({ _id: { $in: schedule.entries.map((entry) => entry.offering) } }).select('course').session(session).lean();
    if (existingOfferings.some((item) => String(item.course) === String(courseId))) throw new ConflictError('This course is already in the draft schedule.');
    const selectedMandatory = new Set(existingOfferings.map((item) => String(item.course)));
    const offeredMandatory = await CourseOffering.find({ term: term._id, isPublished: true, course: { $in: [...mandatory] },
      eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } } }).select('course').session(session).lean();
    const unselectedMandatory = offeredMandatory.map((item) => String(item.course)).filter((id) => !selectedMandatory.has(id));
    if (unselectedMandatory.length) throw new ConflictError('Select the available mandatory courses before adding other courses.');
    const extraRequests = await ExtraHoursRequest.find({ student: studentId, term: term._id, decision: 'approved', activatedAt: { $ne: null }, revokedAt: null }).select('totalHours').session(session).lean();
    const extra = extraRequests.reduce((sum, item) => sum + item.totalHours, 0);
    const entries = [...schedule.entries, { offering: offering._id }];
    const oldHours = await CourseOffering.find({ _id: { $in: schedule.entries.map((entry) => entry.offering) } }).populate('course', 'creditHours').session(session).lean();
    const totalHours = oldHours.reduce((sum, item) => sum + (item.course?.creditHours ?? 0), 0) + course.creditHours;
    const { allowedHours } = allowanceFor(profile);
    if (allowedHours !== null && totalHours > allowedHours + extra) throw new BadRequestError('Adding this course exceeds the available credit hours. Request and activate approved extra hours first.');
    return entries;
  });
}

// #72 Removes a non-mandatory course from the draft. Its slot seats are released by saveEntries.
export async function removeCourse(studentId, courseId, expectedVersion, actor) {
  return saveEntries(studentId, actor, expectedVersion, async ({ schedule, mandatory, session }) => {
    const offerings = await CourseOffering.find({ _id: { $in: schedule.entries.map((entry) => entry.offering) } }).select('course').session(session).lean();
    const offering = offerings.find((item) => String(item.course) === String(courseId));
    const entry = offering && schedule.entries.find((item) => String(item.offering) === String(offering._id));
    if (!entry) throw new NotFoundError('This course is not in the draft schedule. Reload the draft.');
    if (mandatory.has(String(courseId))) {
      throw new ConflictError('Mandatory courses cannot be removed here. Untick them in the mandatory selection or request their removal.');
    }
    if (entry.extraHoursRequest) {
      throw new ConflictError('This course was added through an extra-hours request and can only be removed by reversing that request.');
    }
    return schedule.entries.filter((item) => item !== entry);
  });
}
