import mongoose from 'mongoose';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { getContext } from './advisingSchedule.service.js';
import { removalEligibility } from './mandatoryRemovalEligibility.service.js';
import { syncSeats } from './seatReservation.service.js';
import { announceFreedSeats } from '../utils/seatEvents.js';
import { notifyCoordinators } from './notification.service.js';

function checkReason(eligibility, courseId, reasonType, conflictingCourse) {
  const course = eligibility.courses.find((item) => item.courseId === String(courseId));
  if (!course) throw new ConflictError('This course is no longer mandatory for this term. Reload the student.');
  const basis = course.reasons.find((item) => item.value === reasonType);
  if (!basis?.allowed) throw new BadRequestError(basis?.explanation ?? 'This request needs a supported removal reason. Reject it and ask the Advisor to submit a new request.');
  if (reasonType === 'restrictedPair' && !course.pairs.some((item) => item.courseId === String(conflictingCourse))) {
    throw new BadRequestError('Choose another mandatory or scheduled CS, Math or Physics course.');
  }
}

export async function getRemovalContext(studentId, actor, session = null) {
  const { profile, term, schedule } = await getContext(studentId, actor, session);
  const eligibility = await removalEligibility(profile, term, schedule, session);
  const requests = await MandatoryCourseRemovalRequest.find({ student: studentId, term: term._id })
    .populate('course', 'code name').populate('conflictingCourse', 'code name')
    .populate('requestedBy', 'fullName').populate('decidedBy', 'fullName').sort({ createdAt: -1 }).session(session).lean();
  return { ...eligibility, term: { id: String(term._id), season: term.season, academicYear: term.academicYear },
    processed: Boolean(schedule?.processedAt), requests: requests.map((request) => ({
      id: String(request._id), courseId: String(request.course?._id ?? request.course), code: request.course?.code ?? 'Unavailable course',
      name: request.course?.name ?? '', reason: request.reason, reasonType: request.reasonType,
      conflictingCourse: request.conflictingCourse ? { code: request.conflictingCourse.code, name: request.conflictingCourse.name } : null,
      decision: request.decision, decisionNote: request.decisionNote, createdAt: request.createdAt, decidedAt: request.decidedAt,
      requestedBy: request.requestedBy?.fullName ?? 'Advisor', decidedBy: request.decidedBy?.fullName ?? null, version: request.__v ?? 0,
    })) };
}

async function inTransaction(action) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await action(session); });
    return result;
  } catch (error) {
    if (error.code === 11000) throw new ConflictError('A pending request already exists or the schedule changed. Reload the student and try again.');
    throw error;
  } finally { await session.endSession(); }
}

export async function requestRemoval(studentId, input, actor) {
  if (actor.role !== 'advisor') throw new ForbiddenError('Only an assigned Advisor can request a mandatory-course removal.');
  const result = await inTransaction(async (session) => {
    const { profile, term, schedule } = await getContext(studentId, actor, session);
    if (schedule?.processedAt) throw new ConflictError('Reopen the processed schedule before requesting a removal.');
    checkReason(await removalEligibility(profile, term, schedule, session), input.courseId, input.reasonType, input.conflictingCourse);
    const duplicate = await MandatoryCourseRemovalRequest.exists({ student: studentId, course: input.courseId, decision: null }).session(session);
    if (duplicate) throw new ConflictError('This course already has a pending removal request.');
    // Sharing the schedule write with processing prevents a new Pending request from
    // committing after processing has checked for outstanding decisions.
    if (schedule) {
      const locked = await Schedule.findOneAndUpdate({ _id: schedule._id, __v: schedule.__v ?? 0, processedAt: null },
        { $inc: { __v: 1 }, $set: { lastUpdatedBy: actor.id } }, { session, new: true });
      if (!locked) throw new ConflictError('The schedule changed. Reload the student and try again.');
    } else {
      await Schedule.create([{ student: studentId, term: term._id, entries: [], lastUpdatedBy: actor.id }], { session });
    }
    const [created] = await MandatoryCourseRemovalRequest.create([{ student: studentId, course: input.courseId, term: term._id, requestedBy: actor.id,
      reasonType: input.reasonType, conflictingCourse: input.conflictingCourse ?? null, reason: input.reason,
      reasonCategory: ['makeup1', 'makeup2'].includes(input.reasonType) ? 'incorrectDesignation' : 'deferral' }], { session });
    return { context: await getRemovalContext(studentId, actor, session), requestId: created._id };
  });
  await notifyCoordinators({
    title: 'Mandatory-course removal needs review',
    message: `${actor.fullName} submitted a mandatory-course removal request.`,
    related: { kind: 'mandatoryCourseRemovalRequest', item: result.requestId },
    dedupeKey: `mandatoryCourseRemovalRequest:${result.requestId}`,
  });
  return result.context;
}

export async function decideRemoval(studentId, requestId, input, actor) {
  if (actor.role !== 'coordinator') throw new ForbiddenError('Only a Coordinator can decide a removal request.');
  let released = [];
  const result = await inTransaction(async (session) => {
    const { profile, term, schedule } = await getContext(studentId, actor, session);
    const request = await MandatoryCourseRemovalRequest.findOne({ _id: requestId, student: studentId, term: term._id }).session(session).lean();
    if (!request) throw new NotFoundError('This removal request is unavailable for the student’s current term.');
    if (request.decision || (request.__v ?? 0) !== input.expectedVersion) throw new ConflictError('This request was already decided or changed. Reload it before continuing.');
    if (input.decision === 'approved') {
      if (schedule?.processedAt) throw new ConflictError('Reopen the processed schedule before approving a removal.');
      checkReason(await removalEligibility(profile, term, schedule, session), request.course, request.reasonType, request.conflictingCourse);
      if (request.reasonType === 'restrictedPair' && !input.confirmRestrictedPair) {
        throw new BadRequestError('Verify that the named courses form a restricted pair under university policy before approving.');
      }
      if (schedule) {
        const offerings = await CourseOffering.find({ term: term._id, course: request.course }).select('_id').session(session).lean();
        const ids = new Set(offerings.map((offering) => String(offering._id)));
        if (await SlotChangeRequest.exists({ student: studentId, term: term._id, offering: { $in: [...ids] }, status: 'pending' }).session(session)) {
          throw new ConflictError('Resolve this course’s Pending slot-change requests before removing it.');
        }
        const entries = schedule.entries.filter((entry) => !ids.has(String(entry.offering)));
        released = await syncSeats(schedule.entries, entries, session);
        const updated = await Schedule.findOneAndUpdate({ _id: schedule._id, __v: schedule.__v ?? 0, processedAt: null },
          { $set: { entries, readyForReviewAt: null, readyForReviewBy: null, lastUpdatedBy: actor.id }, $inc: { __v: 1 } }, { session, new: true, runValidators: true });
        if (!updated) throw new ConflictError('The schedule changed. Reload the student and try again.');
      }
    }
    const decided = await MandatoryCourseRemovalRequest.findOneAndUpdate({ _id: request._id, decision: null, __v: input.expectedVersion },
      { $set: { decision: input.decision, decisionNote: input.decisionNote, decidedBy: actor.id, decidedAt: new Date(),
        ...(input.decision === 'approved' && request.reasonType === 'restrictedPair' && { restrictedPairVerifiedBy: actor.id }) }, $inc: { __v: 1 } },
      { session, new: true, runValidators: true });
    if (!decided) throw new ConflictError('Another Coordinator already decided this request. Reload the student.');
    return getRemovalContext(studentId, actor, session);
  });
  announceFreedSeats(released);
  return result;
}
