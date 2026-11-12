// Exit-exam requests (#108). An Advisor asks the Coordinator to replace an advising student's single
// remaining failed course with an exit exam, because the course cannot be repeated before graduation.
// The Coordinator's decision is a later story; an approved request lets a graduation plan leave the
// course unassigned (#103, #107). All business logic and database access lives here.
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { planningContext, requireActiveAdvisor } from './graduationPlan.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { notifyCoordinators } from './notification.service.js';

const statusOf = (request) => request.decision ?? 'pending';

function requestView(request) {
  return {
    id: String(request._id),
    course: request.course?.code ? { id: String(request.course._id), code: request.course.code, name: request.course.name }
      : { id: String(request.course), code: 'Unavailable', name: 'Course no longer in catalogue' },
    reasonType: request.reasonType ?? 'other',
    reason: request.reason,
    status: statusOf(request),
    responseNote: request.responseNote ?? null,
    requestedBy: request.requestedBy?.fullName ? { fullName: request.requestedBy.fullName, email: request.requestedBy.email } : null,
    student: request.student?.fullName ? { id: String(request.student._id), fullName: request.student.fullName, email: request.student.email } : null,
    createdAt: request.createdAt,
    decidedAt: request.decidedAt ?? null,
    // Sent back with a decision (#109) so a stale tab cannot overwrite a newer one.
    version: request.__v ?? 0,
  };
}

// Failed core/huma courses the student still has to pass. A failed elective is not counted:
// another elective can take its place.
function remainingFailedCourses(context) {
  return context.required.filter((course) => context.failed.has(String(course._id)));
}

function eligibility(failedCourses) {
  if (failedCourses.length === 1) return { eligible: true, message: '' };
  return {
    eligible: false,
    message: failedCourses.length
      ? `An exit exam can be requested only when exactly one remaining failed course is left. This student has ${failedCourses.length}: ${failedCourses.map((course) => course.code).join(', ')}.`
      : 'This student has no remaining failed course, so there is nothing to replace with an exit exam.',
  };
}

async function requestsFor(studentId) {
  const requests = await ExitExamRequest.find({ student: studentId })
    .populate({ path: 'course', select: 'code name' })
    .populate({ path: 'requestedBy', select: 'fullName email' })
    .sort({ createdAt: -1 })
    .lean();
  return requests.map(requestView);
}

// Whether a request can be made, the course it would cover, and the student's earlier requests.
export async function getExitExamOptions(studentId, actor) {
  await requireActiveAdvisor(actor);
  const context = await planningContext(studentId);
  const failedCourses = remainingFailedCourses(context);
  const requests = await requestsFor(studentId);
  const { eligible, message } = eligibility(failedCourses);
  const candidate = eligible ? failedCourses[0] : null;
  const open = candidate && requests.find((request) => request.course.id === String(candidate._id)
    && ['pending', 'approved'].includes(request.status));
  return {
    eligible: eligible && !open,
    message: open ? `An exit-exam request for ${candidate.code} is already ${open.status}.` : message,
    course: candidate ? { id: String(candidate._id), code: candidate.code, name: candidate.name,
      creditHours: candidate.creditHours, offeringSeasons: candidate.offeringSeasons } : null,
    requests,
  };
}

export async function requestExitExam({ student, course, reasonType, reason }, actor) {
  await requireActiveAdvisor(actor);
  const context = await planningContext(student);
  const failedCourses = remainingFailedCourses(context);
  const { eligible, message } = eligibility(failedCourses);
  if (!eligible) throw new ConflictError(message);
  const candidate = failedCourses[0];
  if (String(candidate._id) !== course) {
    throw new BadRequestError(`Choose ${candidate.code}: it is the student's only remaining failed course.`);
  }

  const duplicate = new ConflictError(`An exit-exam request for ${candidate.code} is already pending or approved for this student.`);
  if (await ExitExamRequest.exists({ student, course, decision: { $in: [null, 'approved'] } })) throw duplicate;
  try {
    const created = await ExitExamRequest.create({ student, course, reasonType, reason, requestedBy: actor.id });
    await notifyCoordinators({
      title: 'Exit-exam request needs review',
      message: `${actor.fullName} submitted an exit-exam request for ${candidate.code}.`,
      related: { kind: 'exitExamRequest', item: created._id },
      dedupeKey: `exitExamRequest:${created._id}`,
    });
    return { request: requestView({ ...created.toObject?.() ?? created, course: candidate,
      requestedBy: { fullName: actor.fullName, email: actor.email } }) };
  } catch (error) {
    if (error.code === 11000) throw duplicate;
    throw error;
  }
}

// The Advisor's own requests with their status and the Coordinator's response, so a rejected one can be revisited.
export async function listMyExitExams(actor) {
  await requireActiveAdvisor(actor);
  const requests = await ExitExamRequest.find({ requestedBy: actor.id })
    .populate('student', 'fullName email').populate('course', 'code name')
    .populate('requestedBy', 'fullName email').sort({ createdAt: -1 }).lean();
  return { requests: requests.map(requestView) };
}

// #115: an advising student's own exit-exam requests (submitted for them by an Advisor) with their status and, once
// decided, the Coordinator's response.
export async function listExitExamsForStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only students can view exit-exam requests submitted for them.');
  const profile = await StudentProfile.findOne({ user: actor.id }).select('studentType').lean();
  if (profile?.studentType !== 'advising') throw new ForbiddenError('Exit-exam requests are available only to advising students.');
  const requests = await ExitExamRequest.find({ student: actor.id })
    .populate('course', 'code name').populate('requestedBy', 'fullName email').sort({ createdAt: -1 }).lean();
  return { requests: requests.map(requestView) };
}

export async function listPendingExitExams(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can review exit-exam requests.');
  const requests = await ExitExamRequest.find({ decision: null })
    .populate('student', 'fullName email').populate('course', 'code name')
    .populate('requestedBy', 'fullName email').sort({ createdAt: 1 }).lean();
  return { requests: requests.map(requestView) };
}

export async function decideExitExam({ requestId, decision, responseNote, expectedVersion }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can decide exit-exam requests.');
  const request = await ExitExamRequest.findOneAndUpdate(
    { _id: requestId, decision: null, __v: expectedVersion },
    { $set: { decision, responseNote, decidedBy: actor.id, decidedAt: new Date() }, $inc: { __v: 1 } },
    { new: true, runValidators: true },
  ).populate('student', 'fullName email').populate('course', 'code name')
    .populate('requestedBy', 'fullName email').lean();
  if (!request) {
    if (!await ExitExamRequest.exists({ _id: requestId })) throw new NotFoundError('We could not find this exit-exam request.');
    throw new ConflictError('This exit-exam request was already decided or changed. Reload it before continuing.');
  }
  return { request: requestView(request) };
}
