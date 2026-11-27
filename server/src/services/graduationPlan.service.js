// Graduation plans (#103). An Advisor places every remaining course of an advising student in the
// upcoming Winter, Spring or Summer terms. Rules: offering seasons, prerequisite order, the per-term
// credit-hour limit, and an approved exit exam may replace the single failed course it covers.
// All business logic and database access for this feature lives here. Never touch req/res.
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { Course } from '../models/Course.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { StudentProfile } from '../models/StudentProfile.js';
import {
  EXTRA_HOURS_MAX_TOTAL_HOURS,
  GRADUATION_ELECTIVES_REQUIRED,
  GRADUATION_PLAN_MAX_TERMS,
  PROBATION_CREDIT_HOUR_REDUCTION,
  STANDARD_TERM_CREDIT_HOURS,
  TERM_SEASONS,
} from '../constants/academicRules.js';
import { User } from '../models/User.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { allowanceFor } from './advisingSchedule.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { notifyCoordinators } from './notification.service.js';

// Winter, Spring and Summer follow each other inside one academic year (TERM_SEASONS order).
function termIndex({ academicYear, season }) {
  return Number(academicYear.slice(0, 4)) * TERM_SEASONS.length + TERM_SEASONS.indexOf(season);
}

function termAt(index) {
  const year = Math.floor(index / TERM_SEASONS.length);
  return { academicYear: `${year}/${year + 1}`, season: TERM_SEASONS[index % TERM_SEASONS.length] };
}

const termKey = (term) => `${term.academicYear}:${term.season}`;

// A configured term carries its actual published course IDs, even when the list is empty.
async function withPublication(terms, courses) {
  const configured = await AcademicTerm.find({ $or: terms.map(({ academicYear, season }) => ({ academicYear, season })) })
    .select('academicYear season').lean();
  if (!configured.length) return terms;
  const published = courses.length ? await CourseOffering.find({
    term: { $in: configured.map(term => term._id) }, course: { $in: courses.map(course => course._id) }, isPublished: true,
  }).select('term course').lean() : [];
  const byId = new Map(configured.map(term => [String(term._id), []]));
  for (const offering of published) byId.get(String(offering.term))?.push(String(offering.course));
  const byTerm = new Map(configured.map(term => [termKey(term), byId.get(String(term._id))]));
  return terms.map(term => {
    const publishedCourseIds = byTerm.get(termKey(term));
    return publishedCourseIds ? { ...term, publishedCourseIds } : term;
  });
}

export function hasPublishedOffering(course, term) {
  return !term.publishedCourseIds || term.publishedCourseIds.includes(String(course._id));
}

const seasonName = (season) => `${season[0].toUpperCase()}${season.slice(1)}`;
export const termLabel = (term) => `${seasonName(term.season)} ${term.academicYear}`;

export async function requireActiveAdvisor(actor) {
  if (actor?.role !== 'advisor') throw new ForbiddenError('Only Advisors can create graduation plans.');
  if (!await AdvisorProfile.exists({ user: actor.id, removedAt: null })) {
    throw new ForbiddenError('You are no longer in the advising system. Ask a Coordinator to add you back before planning.');
  }
}

async function findAdvisingStudent(studentId) {
  const profile = await StudentProfile.findOne({ user: studentId })
    .select('user studentId studentType major currentSemester academicStanding gpa')
    .populate({ path: 'user', match: { role: 'student' }, select: 'fullName email' })
    .lean();
  if (!profile?.user) throw new NotFoundError('We could not find that student. Return to the student directory.');
  if (profile.studentType !== 'advising') {
    throw new BadRequestError('Graduation plans are only created for advising students.');
  }
  return profile;
}

// Approved extra hours raise the limit of the term they were approved for: the standard allowance plus the
// approved hours, never above the university maximum. Term key ('2026/2027:spring') → limit.
async function getApprovedCreditLimits(studentId, standardHours) {
  if (standardHours == null) return new Map();
  const approved = await ExtraHoursRequest.find({
    student: studentId, decision: 'approved', withdrawnAt: null, cancelledAt: null, revokedAt: null,
  }).select('term totalHours').populate('term', 'academicYear season').lean();
  const limits = new Map();
  for (const request of approved) {
    if (!request.term) continue;
    const key = termKey(request.term);
    limits.set(key, Math.min(EXTRA_HOURS_MAX_TOTAL_HOURS, (limits.get(key) ?? standardHours) + request.totalHours));
  }
  return limits;
}

// The student's own standard allowance (semester-based, reduced on probation) applies to Winter and Spring.
// The requirements give Summer no allowance, so it keeps its configured limit.
function creditLimitFor(term, profile, approvedLimits) {
  const approved = approvedLimits.get(termKey(term));
  if (approved) return { creditLimit: approved, approvedLimit: true };
  const { allowedHours } = allowanceFor(profile);
  if (allowedHours != null && term.season !== 'summer') return { creditLimit: allowedHours, approvedLimit: false };
  const reduction = profile.academicStanding === 'probation' ? PROBATION_CREDIT_HOUR_REDUCTION : 0;
  return { creditLimit: Math.max(STANDARD_TERM_CREDIT_HOURS[term.season] - reduction, 0), approvedLimit: false };
}

function byCurriculumOrder(major) {
  const semester = (course) => course.curriculum.find((entry) => entry.major === major)?.semester ?? 99;
  return (left, right) => semester(left) - semester(right) || left.code.localeCompare(right.code);
}

// Everything the rules need, derived from CourseRecord and the student's major catalogue.
// Also used by exit-exam requests (#108) to find the student's remaining failed courses.
export async function planningContext(studentId) {
  const profile = await findAdvisingStudent(studentId);
  const [records, curriculum, approvedExams, referenceTerm, approvedLimits] = await Promise.all([
    CourseRecord.find({ student: studentId }).select('course status').lean(),
    Course.find({ 'curriculum.major': profile.major })
      .select('code name creditHours type curriculum prerequisites offeringSeasons')
      .populate({ path: 'prerequisites', select: 'code name' })
      .lean(),
    ExitExamRequest.find({ student: studentId, decision: 'approved' }).select('course reason decidedAt').lean(),
    findCurrentTerm(),
    getApprovedCreditLimits(studentId, allowanceFor(profile).allowedHours),
  ]);
  if (!referenceTerm) {
    throw new ConflictError('No academic term exists yet. Ask an Administrator to create the current term before planning.');
  }

  const passed = new Set();
  const current = new Set();
  const failed = new Set();
  for (const record of records) {
    const id = String(record.course?._id ?? record.course);
    if (record.status === 'passed') passed.add(id);
    if (record.status === 'current') current.add(id);
    if (record.status === 'failed') failed.add(id);
  }
  for (const id of passed) { current.delete(id); failed.delete(id); }

  const isDone = (course) => passed.has(String(course._id)) || current.has(String(course._id));
  const remaining = curriculum.filter((course) => !isDone(course)).sort(byCurriculumOrder(profile.major));
  const required = remaining.filter((course) => course.type !== 'elective');
  const electiveOptions = remaining.filter((course) => course.type === 'elective');
  const electivesTaken = curriculum.filter((course) => course.type === 'elective' && isDone(course)).length;
  const exams = new Map(approvedExams
    .filter((exam) => failed.has(String(exam.course)))
    .map((exam) => [String(exam.course), exam]));

  const firstIndex = termIndex(referenceTerm) + 1;
  const upcomingTerms = Array.from({ length: GRADUATION_PLAN_MAX_TERMS }, (_, offset) => {
    const term = termAt(firstIndex + offset);
    return { ...term, ...creditLimitFor(term, profile, approvedLimits) };
  });

  return {
    profile, required, electiveOptions, exams, failed,
    availableTerms: await withPublication(upcomingTerms, remaining),
    referenceTerm: { academicYear: referenceTerm.academicYear, season: referenceTerm.season },
    electivesNeeded: Math.min(Math.max(GRADUATION_ELECTIVES_REQUIRED - electivesTaken, 0), electiveOptions.length),
    satisfied: new Set([...passed, ...current]),
    catalogue: new Map(curriculum.map((course) => [String(course._id), course])),
  };
}

// Checks a plan against every #103 rule and returns all findings at once:
// - errors: placements that are wrong now (season, prerequisite order, credit limit, unknown course).
// - incomplete: what an unfinished draft (#106) may still lack: unassigned courses, the elective
//   count, and prerequisites not yet placed anywhere in the plan. Submission needs both empty.
export function checkPlan(terms, context) {
  const errors = [];
  const incomplete = [];
  const placeable = new Map([...context.required, ...context.electiveOptions].map((course) => [String(course._id), course]));
  const available = new Map(context.availableTerms.map((term) => [termKey(term), term]));
  const ordered = [...terms].sort((left, right) => termIndex(left) - termIndex(right));
  const plannedIds = new Set(ordered.flatMap((term) => term.courses));

  // An approved exit exam replaces its failed course only when that course is left out of the plan.
  const examCourse = context.required
    .map((course) => String(course._id))
    .find((id) => context.exams.has(id) && !plannedIds.has(id));
  const satisfied = new Set([...context.satisfied, ...(examCourse ? [examCourse] : [])]);

  const placed = new Set();
  for (const term of ordered) {
    const label = termLabel(term);
    const limits = available.get(termKey(term));
    if (!limits) {
      errors.push(`${label} is not one of the next ${GRADUATION_PLAN_MAX_TERMS} terms after ${termLabel(context.referenceTerm)}. Choose an upcoming term.`);
      continue;
    }
    let hours = 0;
    for (const id of term.courses) {
      const course = placeable.get(id);
      if (!course) {
        const known = context.catalogue.get(id);
        errors.push(known
          ? `${known.code} is already passed or in progress, so it does not belong in the plan.`
          : `${label} contains a course that is not in the student's ${context.profile.major} curriculum.`);
        continue;
      }
      if (placed.has(id)) {
        errors.push(`${course.code} is planned in more than one term. Keep it in one term only.`);
        continue;
      }
      placed.add(id);
      hours += course.creditHours;
      if (!course.offeringSeasons.includes(term.season)) {
        errors.push(`${course.code} is offered only in ${course.offeringSeasons.map(seasonName).join(' and ')}, so it cannot be taken in ${label}.`);
      }
      if (!hasPublishedOffering(course, limits)) {
        errors.push(`${course.code} has no published offering in ${label}. Choose another term or ask an Administrator to publish it.`);
      }
      for (const prerequisite of course.prerequisites ?? []) {
        const prerequisiteId = String(prerequisite._id ?? prerequisite);
        if (satisfied.has(prerequisiteId)) continue;
        const message = `${course.code} in ${label} needs ${prerequisite.code ?? 'a prerequisite'} passed or planned in an earlier term.`;
        // Planned in the same or a later term is wrong; not planned yet is only unfinished.
        (plannedIds.has(prerequisiteId) ? errors : incomplete).push(message);
      }
    }
    if (hours > limits.creditLimit) {
      errors.push(`${label} has ${hours} credit hours, above this student's limit of ${limits.creditLimit}. Move a course to another term.`);
    }
    // Courses count as prerequisites only for later terms, never for the same term.
    for (const id of term.courses) satisfied.add(id);
  }

  const unassigned = context.required.filter((course) => !placed.has(String(course._id)) && String(course._id) !== examCourse);
  if (unassigned.length) {
    incomplete.push(`Assign every remaining course to a term. Still unassigned: ${unassigned.map((course) => course.code).join(', ')}.`);
  }
  const electives = context.electiveOptions.filter((course) => placed.has(String(course._id))).length;
  if (electives !== context.electivesNeeded) {
    incomplete.push(`Plan exactly ${context.electivesNeeded} elective${context.electivesNeeded === 1 ? '' : 's'}; this plan has ${electives}.`);
  }

  return { errors, incomplete, exitExamRequest: examCourse ? context.exams.get(examCourse)._id : null, ordered };
}

function courseView(course, context) {
  const id = String(course._id);
  const exam = context.exams.get(id);
  return {
    id, code: course.code, name: course.name, creditHours: course.creditHours, type: course.type,
    recommendedSemester: course.curriculum.find((entry) => entry.major === context.profile.major)?.semester ?? null,
    offeringSeasons: course.offeringSeasons,
    prerequisites: (course.prerequisites ?? []).map((item) => ({
      id: String(item._id ?? item), code: item.code ?? 'Unavailable', completed: context.satisfied.has(String(item._id ?? item)),
    })),
    failed: context.failed.has(id),
    approvedExitExam: exam ? { id: String(exam._id), reason: exam.reason, decidedAt: exam.decidedAt } : null,
  };
}

// `issues` lists everything still to fix before the plan can be submitted (#107).
function planView(plan, issues = []) {
  return {
    issues,
    id: String(plan._id),
    terms: plan.terms.map((term) => ({ academicYear: term.academicYear, season: term.season, courses: term.courses.map(String) })),
    exitExamRequest: plan.exitExamRequest ? String(plan.exitExamRequest) : null,
    submittedAt: plan.submittedAt ?? null, createdAt: plan.createdAt, updatedAt: plan.updatedAt,
    decision: plan.decision ?? null, decisionNote: plan.decisionNote ?? null,
    decidedAt: plan.decidedAt ?? null,
    // Sent back on update (#104) so a stale tab cannot overwrite a newer save.
    version: plan.__v ?? 0,
  };
}

// Headline for a refused save or submit. Rule breaks (wrong placements) and unfinished work (#107: a course
// without a term, missing electives) are told apart, so a plan that is only unfinished is not called broken.
// The full list goes in the error details.
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
function planProblemMessage(errors, left) {
  if (!left.length) {
    return errors.length === 1 ? errors[0] : `This graduation plan breaks ${plural(errors.length, 'rule')}. Fix them and try again.`;
  }
  if (!errors.length) {
    return left.length === 1 ? `This graduation plan is not finished yet. ${left[0]}`
      : `This graduation plan is not finished yet: ${plural(left.length, 'item')} still need attention before it can be submitted.`;
  }
  return `This graduation plan breaks ${plural(errors.length, 'rule')} and is not finished yet (${plural(left.length, 'item')} left). Fix them before submitting.`;
}

// Throws every wrong placement at once; an unfinished draft (#106) may still be incomplete.
// Returns the plan fields to store and the remaining issues.
function validPlanFields(terms, context, { requireComplete = false } = {}) {
  const { errors, incomplete, exitExamRequest, ordered } = checkPlan(terms, context);
  const left = requireComplete ? incomplete : [];
  if (errors.length || left.length) {
    throw new BadRequestError(planProblemMessage(errors, left), [...errors, ...left]);
  }
  return {
    fields: { exitExamRequest,
      terms: ordered.map((term) => ({ academicYear: term.academicYear, season: term.season, courses: term.courses })) },
    issues: incomplete,
  };
}

// Re-checks a stored plan against today's records and catalogue.
function storedPlanIssues(plan, context) {
  const { errors, incomplete } = checkPlan(plan.terms.map((term) => ({ ...term, courses: term.courses.map(String) })), context);
  return [...errors, ...incomplete];
}

// A plan that is submitted: awaiting the Coordinator's decision (#107) or accepted (#113). A rejected plan clears
// `submittedAt` and is a private draft again. Both submitted states keep the plan read-only and block another plan.
const AWAITING_DECISION = { submittedAt: { $ne: null } };

const versionMatch = (version) => (version === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: version });

// Builder data: remaining courses, upcoming terms with their limits, and the Advisor's own plan:
// their draft, otherwise their latest submitted plan (read-only).
export async function getPlanningOptions(studentId, actor) {
  await requireActiveAdvisor(actor);
  const context = await planningContext(studentId);
  const plan = await GraduationPlan.findOne({ student: studentId, createdBy: actor.id, submittedAt: null }).lean()
    ?? await GraduationPlan.findOne({ student: studentId, createdBy: actor.id, ...AWAITING_DECISION }).sort({ submittedAt: -1 }).lean();
  const { profile } = context;
  return {
    student: {
      userId: String(profile.user._id), fullName: profile.user.fullName, email: profile.user.email,
      studentId: profile.studentId, major: profile.major, currentSemester: profile.currentSemester,
      academicStanding: profile.academicStanding,
    },
    referenceTerm: context.referenceTerm,
    terms: context.availableTerms,
    requiredCourses: context.required.map((course) => courseView(course, context)),
    electiveOptions: context.electiveOptions.map((course) => courseView(course, context)),
    electivesNeeded: context.electivesNeeded,
    plan: plan ? planView(plan, plan.submittedAt ? [] : storedPlanIssues(plan, context)) : null,
  };
}

// #103 create / #106 save unfinished: the new plan is a private draft of its Advisor.
export async function createPlan(studentId, terms, actor) {
  await requireActiveAdvisor(actor);
  const context = await planningContext(studentId);
  const draftConflict = new ConflictError('You already have a draft graduation plan for this student. Reload the page to open it.');
  if (await GraduationPlan.exists({ student: studentId, createdBy: actor.id, submittedAt: null })) throw draftConflict;
  const submittedPlan = await GraduationPlan.findOne({ student: studentId, createdBy: actor.id, ...AWAITING_DECISION })
    .select('decision').lean();
  if (submittedPlan) {
    throw new ConflictError(submittedPlan.decision === 'accepted'
      ? 'The Coordinator accepted your graduation plan for this student, so it is final and you cannot start another one.'
      : 'Your submitted plan for this student is awaiting the Coordinator’s decision, so you cannot start another one yet.');
  }

  const { fields, issues } = validPlanFields(terms, context);
  try {
    const plan = await GraduationPlan.create({ student: studentId, createdBy: actor.id, ...fields });
    return { plan: planView(plan, issues) };
  } catch (error) {
    if (error.code === 11000) throw draftConflict;
    throw error;
  }
}

// #104: only the Advisor who created a plan may update it, and only while it is a draft.
// Other users get 404 so a private draft is never revealed.
export async function updatePlan(planId, { terms, expectedVersion }, actor) {
  await requireActiveAdvisor(actor);
  const notFound = new NotFoundError('We could not find this graduation plan among your plans. Return to the student directory.');
  const stale = new ConflictError('This plan changed in another tab or session. Reload the page before saving again.');
  const submitted = new ConflictError('This plan has been submitted, so it can no longer be updated.');

  const current = await GraduationPlan.findById(planId).select('student createdBy submittedAt __v').lean();
  if (!current || String(current.createdBy) !== actor.id) throw notFound;
  if (current.submittedAt) throw submitted;
  if ((current.__v ?? 0) !== expectedVersion) throw stale;

  const { fields, issues } = validPlanFields(terms, await planningContext(String(current.student)));
  // Conditional write: the plan must still be this Advisor's draft at the version they edited.
  const versionFilter = versionMatch(expectedVersion);
  const plan = await GraduationPlan.findOneAndUpdate(
    { _id: planId, createdBy: actor.id, submittedAt: null, ...versionFilter },
    { $set: fields, $inc: { __v: 1 } },
    { new: true, runValidators: true },
  ).lean();
  if (plan) return { plan: planView(plan, issues) };

  const latest = await GraduationPlan.findById(planId).select('submittedAt').lean();
  if (!latest) throw notFound;
  throw latest.submittedAt ? submitted : stale;
}

// #105: only the Advisor who created a plan may delete it, and only while it is a draft. A draft is
// private and has never been submitted, so it is removed outright; submitted plans are kept.
export async function deletePlan(planId, expectedVersion, actor) {
  await requireActiveAdvisor(actor);
  const notFound = new NotFoundError('We could not find this graduation plan among your plans. Return to the student directory.');
  const stale = new ConflictError('This plan changed in another tab or session. Reload the page before deleting it.');
  const submitted = new ConflictError('This plan has been submitted, so it can no longer be deleted.');

  const current = await GraduationPlan.findById(planId).select('createdBy submittedAt __v').lean();
  if (!current || String(current.createdBy) !== actor.id) throw notFound;
  if (current.submittedAt) throw submitted;
  if ((current.__v ?? 0) !== expectedVersion) throw stale;

  // Conditional delete: still this Advisor's draft at the version they saw.
  const versionFilter = versionMatch(expectedVersion);
  const { deletedCount } = await GraduationPlan.deleteOne({ _id: planId, createdBy: actor.id, submittedAt: null, ...versionFilter });
  if (deletedCount === 1) return { deletedPlanId: planId };

  const latest = await GraduationPlan.findById(planId).select('submittedAt').lean();
  if (!latest) throw notFound;
  throw latest.submittedAt ? submitted : stale;
}

// #107: the creator submits a finished draft. Every remaining course must be planned, except the
// single failed course an approved exit exam replaces. The plan then becomes read-only while it
// awaits the Coordinator’s decision, and only one plan per student can await a decision.
export async function submitPlan(planId, expectedVersion, actor) {
  await requireActiveAdvisor(actor);
  const notFound = new NotFoundError('We could not find this graduation plan among your plans. Return to the student directory.');
  const stale = new ConflictError('This plan changed in another tab or session. Reload the page before submitting it.');
  const submitted = new ConflictError('This plan has already been submitted and is awaiting the Coordinator’s decision.');

  const current = await GraduationPlan.findById(planId).select('student createdBy submittedAt terms __v').lean();
  if (!current || String(current.createdBy) !== actor.id) throw notFound;
  if (current.submittedAt) throw submitted;
  if ((current.__v ?? 0) !== expectedVersion) throw stale;
  if (await GraduationPlan.exists({ student: current.student, _id: { $ne: planId }, ...AWAITING_DECISION })) {
    throw new ConflictError('Another graduation plan for this student is already awaiting the Coordinator’s decision.');
  }

  // Re-check the stored terms against today's records, now requiring a complete plan.
  const context = await planningContext(String(current.student));
  const { fields } = validPlanFields(current.terms.map((term) => ({ ...term, courses: term.courses.map(String) })), context,
    { requireComplete: true });
  const plan = await GraduationPlan.findOneAndUpdate(
    { _id: planId, createdBy: actor.id, submittedAt: null, ...versionMatch(expectedVersion) },
    { $set: { exitExamRequest: fields.exitExamRequest, submittedAt: new Date(), decision: null, decisionNote: null, decidedBy: null, decidedAt: null }, $inc: { __v: 1 } },
    { new: true, runValidators: true },
  ).lean();
  if (plan) {
    await notifyCoordinators({
      title: 'Graduation plan needs review',
      message: `${actor.fullName} submitted a graduation plan for review.`,
      related: { kind: 'graduationPlan', item: plan._id },
      dedupeKey: `graduationPlan:${plan._id}:${plan.submittedAt.toISOString()}`,
    });
    return { plan: planView(plan) };
  }

  const latest = await GraduationPlan.findById(planId).select('submittedAt').lean();
  if (!latest) throw notFound;
  throw latest.submittedAt ? submitted : stale;
}

// Review rows for a set of plans: course codes per term plus the student and the creating Advisor.
async function plansWithDetails(plans) {
  const courses = await Course.find({ _id: { $in: plans.flatMap((plan) => plan.terms.flatMap((term) => term.courses)) } })
    .select('code name creditHours').lean();
  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const studentIds = new Map((await StudentProfile.find({ user: { $in: plans.map((plan) => plan.student?._id).filter(Boolean) } })
    .select('user studentId').lean()).map((profile) => [String(profile.user), profile.studentId]));
  // The failed course an approved exit exam replaces, so review screens can say why it is off the line.
  const examIds = plans.map((plan) => plan.exitExamRequest).filter(Boolean);
  const examCourses = new Map(examIds.length ? (await ExitExamRequest.find({ _id: { $in: examIds } })
    .populate('course', 'code name').lean()).map((exam) => [String(exam._id), exam.course]) : []);
  const examCourseOf = (plan) => {
    const course = plan.exitExamRequest && examCourses.get(String(plan.exitExamRequest));
    return course?.code ? { code: course.code, name: course.name } : null;
  };
  return plans.map((plan) => ({
    ...planView(plan),
    // Course codes for the review screens; `terms[].courses` keeps the plain IDs.
    termDetails: plan.terms.map((term) => ({
      academicYear: term.academicYear, season: term.season,
      courses: term.courses.map((id) => {
        const course = courseById.get(String(id));
        return { id: String(id), code: course?.code ?? 'Unavailable', name: course?.name ?? '', creditHours: course?.creditHours ?? 0 };
      }),
    })),
    student: plan.student ? { id: String(plan.student._id), fullName: plan.student.fullName, email: plan.student.email,
      studentId: studentIds.get(String(plan.student._id)) ?? null } : null,
    exitExamCourse: examCourseOf(plan),
    advisor: plan.createdBy ? { id: String(plan.createdBy._id), fullName: plan.createdBy.fullName, email: plan.createdBy.email } : null,
  }));
}

export async function listPendingPlans(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can review graduation plans.');
  const plans = await GraduationPlan.find({ submittedAt: { $ne: null }, decision: null })
    .populate('student', 'fullName email').populate('createdBy', 'fullName email')
    .sort({ submittedAt: 1 }).lean();
  return { plans: await plansWithDetails(plans) };
}

// #110: submitted plans and their status. A Coordinator sees every submitted plan. An Advisor sees the plans they
// submitted plus their own plans the Coordinator rejected: a rejected plan is that Advisor's private draft again, and
// listing it (status `rejected`, with the note) lets them return to it. Other private drafts never appear.
// The Coordinator's #111 filters (status, Advisor, submission date) and #112 search (student ID, student or Advisor
// name or email) narrow that same set, so a filter can never reveal a draft. Searching and filtering are Coordinator
// stories only, so an Advisor's filter parameters are ignored and they always get their full list.
export async function listSubmittedPlans(actor, query = {}) {
  if (actor?.role === 'advisor') await requireActiveAdvisor(actor);
  else if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Advisors and Coordinators can view submitted graduation plans.');
  const filters = actor.role === 'coordinator' ? query : {};
  const filter = actor.role === 'advisor'
    ? { createdBy: actor.id, $or: [{ submittedAt: { $ne: null } }, { decision: 'rejected' }] }
    : { submittedAt: { $ne: null } };
  const plans = await GraduationPlan.find(filter)
    .populate('student', 'fullName email').populate('createdBy', 'fullName email')
    .sort({ updatedAt: -1 }).lean();
  let listed = (await plansWithDetails(plans)).map((plan) => ({
    ...plan,
    status: !plan.submittedAt ? 'rejected' : plan.decision === 'accepted' ? 'accepted' : 'awaiting_decision',
  }));

  const search = String(filters.search ?? '').trim().toLowerCase();
  if (search) {
    listed = listed.filter((plan) =>
      (plan.student?.studentId ?? '').toLowerCase().includes(search)
      || (plan.student?.fullName ?? '').toLowerCase().includes(search)
      || (plan.student?.email ?? '').toLowerCase().includes(search)
      || (plan.advisor?.fullName ?? '').toLowerCase().includes(search)
      || (plan.advisor?.email ?? '').toLowerCase().includes(search));
  }

  if (filters.status) {
    listed = listed.filter((plan) => plan.status === filters.status);
  }
  if (filters.advisor) {
    listed = listed.filter((plan) => plan.advisor?.id === String(filters.advisor));
  }
  if (filters.fromDate || filters.toDate) {
    const from = filters.fromDate ? new Date(`${filters.fromDate}T00:00:00.000Z`) : null;
    const to = filters.toDate ? new Date(`${filters.toDate}T23:59:59.999Z`) : null;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      throw new BadRequestError('The submission date range is not valid.');
    }
    if (from && to && from > to) throw new BadRequestError('The start date must not be after the end date.');
    listed = listed.filter((plan) => {
      if (!plan.submittedAt) return false;
      const submittedAt = new Date(plan.submittedAt);
      return (!from || submittedAt >= from) && (!to || submittedAt <= to);
    });
  }

  return { plans: listed };
}

// #111: the Advisors who have submitted plans, for the Coordinator's Advisor filter.
export async function listPlanAdvisors(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can filter plans by Advisor.');
  const ids = await GraduationPlan.distinct('createdBy', { submittedAt: { $ne: null } });
  const advisors = await User.find({ _id: { $in: ids } }).select('fullName email').sort({ fullName: 1 }).lean();
  return { advisors: advisors.map((user) => ({ id: String(user._id), fullName: user.fullName, email: user.email })) };
}

// #114: an advising student's own graduation plan, only once the Coordinator accepted it. Drafts, plans awaiting a
// decision and rejected plans are never shown, and neither is the Coordinator's response note (it is for the Advisor).
export async function getMyAcceptedPlan(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only students can view their own graduation plan.');
  const profile = await StudentProfile.findOne({ user: actor.id }).select('studentType').lean();
  if (profile?.studentType !== 'advising') throw new ForbiddenError('Graduation plans are available only to advising students.');
  const plan = await GraduationPlan.findOne({ student: actor.id, decision: 'accepted', submittedAt: { $ne: null } })
    .populate('createdBy', 'fullName email').sort({ decidedAt: -1 }).lean();
  if (!plan) return { plan: null };
  const courses = await Course.find({ _id: { $in: plan.terms.flatMap((term) => term.courses) } }).select('code name creditHours').lean();
  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const exitExam = plan.exitExamRequest
    ? await ExitExamRequest.findById(plan.exitExamRequest).populate('course', 'code name').lean() : null;
  return {
    plan: {
      id: String(plan._id),
      acceptedAt: plan.decidedAt,
      advisor: plan.createdBy ? { fullName: plan.createdBy.fullName, email: plan.createdBy.email } : null,
      terms: plan.terms.map((term) => {
        const termCourses = term.courses.map((id) => {
          const course = courseById.get(String(id));
          return { id: String(id), code: course?.code ?? 'Unavailable', name: course?.name ?? '', creditHours: course?.creditHours ?? 0 };
        });
        return { academicYear: term.academicYear, season: term.season, courses: termCourses,
          creditHours: termCourses.reduce((sum, course) => sum + course.creditHours, 0) };
      }),
      exitExamCourse: exitExam?.course?.code ? { code: exitExam.course.code, name: exitExam.course.name } : null,
    },
  };
}

export async function decidePlan({ planId, decision, responseNote, expectedVersion }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can decide graduation plans.');
  const now = new Date();
  const update = decision === 'rejected'
    ? {
      $set: { submittedAt: null, decision, decisionNote: responseNote, decidedBy: actor.id, decidedAt: now },
      $push: { decisionHistory: { decision, note: responseNote, decidedBy: actor.id, decidedAt: now } },
      $inc: { __v: 1 },
    }
    : {
      $set: { decision, decisionNote: responseNote, decidedBy: actor.id, decidedAt: now },
      $push: { decisionHistory: { decision, note: responseNote, decidedBy: actor.id, decidedAt: now } },
      $inc: { __v: 1 },
    };
  const plan = await GraduationPlan.findOneAndUpdate(
    { _id: planId, submittedAt: { $ne: null }, decision: null, __v: expectedVersion },
    update,
    { new: true, runValidators: true },
  ).populate('student', 'fullName email').populate('createdBy', 'fullName email').lean();
  if (!plan) {
    if (!await GraduationPlan.exists({ _id: planId })) throw new NotFoundError('We could not find this graduation plan. It may have been deleted.');
    throw new ConflictError('This graduation plan was already decided or changed. Reload it before continuing.');
  }
  return { plan: { ...planView(plan), student: plan.student ? { id: String(plan.student._id), fullName: plan.student.fullName } : null } };
}
