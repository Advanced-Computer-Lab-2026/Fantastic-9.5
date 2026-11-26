// #31 view a student's current weekly schedule. The same payload carries the credit
// hours and per-course groups used by #32 and #33, and the #49 export permission.
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { WEEK_DAYS } from '../constants/academicRules.js';
import { requiredSlotTypes } from '../utils/scheduleEntries.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

// Loads offerings with their course in one query, keyed by offering id.
// Pass a transaction `session` when the offering read belongs to a transaction.
export async function loadOfferings(entries, session = null) {
  const offeringIds = [...new Set(entries.map((entry) => String(entry.offering)))];
  if (!offeringIds.length) return new Map();
  let query = CourseOffering.find({ _id: { $in: offeringIds } })
    .populate({ path: 'course', model: Course, select: 'code name creditHours type lectureHours tutorialHours labHours' });
  if (session) query = query.session(session);
  const offerings = await query.lean();
  return new Map(offerings.map((offering) => [String(offering._id), offering]));
}

// Turns schedule or template entries into courses with their lecture, tutorial and
// lab groups. `complete` is false when an offering is gone or a required slot is missing.
// Pass `byId` from loadOfferings to resolve several schedules with one query.
export async function resolveScheduleEntries(entries = [], byId = null) {
  byId ??= await loadOfferings(entries);
  let complete = entries.length > 0;
  const courses = [];
  for (const entry of entries) {
    const offering = byId.get(String(entry.offering));
    if (!offering?.course) { complete = false; continue; }
    const groups = [];
    for (const type of requiredSlotTypes(offering)) {
      const slot = offering.slots.find((item) => String(item._id) === String(entry[`${type}Slot`]) && item.type === type);
      if (!slot) { complete = false; continue; }
      groups.push({ id: String(slot._id), type, groupNumber: slot.groupNumber, sessions: slot.sessions });
    }
    const { course } = offering;
    courses.push({ offering: String(offering._id), code: course.code, name: course.name,
      creditHours: course.creditHours, type: course.type, instructors: offering.instructors ?? [], groups });
  }
  courses.sort((left, right) => left.code.localeCompare(right.code));

  const busyDays = new Set(courses.flatMap((course) => course.groups.flatMap((group) => group.sessions.map((session) => session.day))));
  return {
    courses,
    complete,
    totalCreditHours: courses.reduce((total, course) => total + course.creditHours, 0),
    daysOff: WEEK_DAYS.filter((day) => !busyDays.has(day)),
  };
}

// Server-side #31 permissions: students see only themselves (checked before any lookup),
// Advisors only advising students. Coordinators and Administrators may view any student.
function assertCanView(actor, profile) {
  if (actor.role === 'advisor' && profile.studentType !== 'advising') {
    throw new ForbiddenError('Advisors can view advising students’ schedules only.');
  }
}

// Normal students see only a processed schedule. Advising students also see a complete
// draft once it is marked ready for review; incomplete drafts stay hidden.
function isVisibleToStudent(profile, schedule, resolved) {
  if (schedule.processedAt) return true;
  return profile.studentType === 'advising' && Boolean(schedule.readyForReviewAt) && resolved.complete;
}

function unavailableMessage(actor, profile, term) {
  if (!term) return 'No academic term has been set up yet. Check back once the term is announced.';
  const termLabel = `${term.season} ${term.academicYear}`;
  if (actor.role !== 'student') return `This student has no schedule for ${termLabel} yet.`;
  return profile.studentType === 'normal'
    ? `You don’t have a schedule for ${termLabel} yet. It appears here once a Coordinator assigns your study group.`
    : `Your advisor is still preparing your ${termLabel} schedule. It appears here once it is ready for your review.`;
}

export async function getStudentSchedule(studentUserId, actor) {
  if (actor.role === 'student' && actor.id !== studentUserId) throw new ForbiddenError('You can only view your own schedule.');
  const [user, profile] = await Promise.all([
    User.findOne({ _id: studentUserId, role: 'student' }).select('fullName email').lean(),
    StudentProfile.findOne({ user: studentUserId }).lean(),
  ]);
  if (!user || !profile) throw new NotFoundError('We could not find that student. Return to the student list and try again.');
  assertCanView(actor, profile);

  const term = await findCurrentTerm();
  const schedule = term ? await Schedule.findOne({ student: studentUserId, term: term._id }).lean() : null;
  const resolved = schedule ? await resolveScheduleEntries(schedule.entries) : null;
  // The project is itself a valid study plan; companion courses are optional (#60).
  if (resolved && schedule.bachelorProject && !schedule.entries.length) resolved.complete = true;
  const available = Boolean(schedule) && (actor.role !== 'student' || isVisibleToStudent(profile, schedule, resolved));

  return {
    student: { userId: studentUserId, fullName: user.fullName, email: user.email, studentId: profile.studentId,
      studentType: profile.studentType, major: profile.major, currentSemester: profile.currentSemester,
      studyGroup: profile.studyGroup ?? null },
    term: term ? { id: String(term._id), academicYear: term.academicYear, season: term.season } : null,
    // A hidden draft reports "Not Started" to its student so its existence does not leak.
    workflowStatus: getWorkflow(profile, available ? schedule : null).workflowStatus,
    available,
    slotChangesOpen: Boolean(available && profile.studentType === "advising" && schedule.readyForReviewAt && !schedule.processedAt && new Date(term.advisingDeadline) > new Date()),
    // #49: students may download or print only their own processed schedule.
    canExport: available && actor.role === 'student' && Boolean(schedule.processedAt),
    canRequestSlotChange: available && actor.role === 'student' && profile.studentType === 'advising'
      && Boolean(schedule.readyForReviewAt) && !schedule.processedAt
      && new Date() < new Date(term.advisingDeadline),
    message: available ? '' : unavailableMessage(actor, profile, term),
    schedule: available ? { id: String(schedule._id), readyForReviewAt: schedule.readyForReviewAt,
      bachelorProjectSeason: schedule.bachelorProject?.season ?? null, processedAt: schedule.processedAt, updatedAt: schedule.updatedAt, ...resolved } : null,
    weekDays: WEEK_DAYS,
  };
}
