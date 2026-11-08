// #35 whole-schedule swap requests: view my request state and submit before
// the term's swap deadline. Eligibility comes from #34 (scheduleSwap.service.js).
import mongoose from 'mongoose';
import { loadSwapContext, findEligibleGroups, swapViews } from './scheduleSwap.service.js';
import { resolveScheduleEntries } from './scheduleView.service.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { WEEK_DAYS } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

// Submissions are only accepted strictly before the swap deadline (server-side only;
// the frontend shows the same deadline read from the term).
function swapOpen(term, now = new Date()) {
  return Boolean(term?.swapDeadline && now < new Date(term.swapDeadline));
}

function requestView(request) {
  return {
    id: String(request._id),
    desiredGroupNumbers: request.desiredGroupNumbers,
    currentGroupNumber: request.currentGroupNumber ?? null,
    status: request.status,
    submittedAt: request.createdAt ?? null,
  };
}

// One request that carries the current group and schedule (read-only server data),
// the eligible destination groups and the student's active request, if any.
export async function getMySwapRequest(actor) {
  const { profile, term, schedule } = await loadSwapContext(actor);
  const result = { ...swapViews(term && { id: String(term._id), academicYear: term.academicYear, season: term.season, swapDeadline: term.swapDeadline ?? null },
    schedule?.processedAt ? profile.studyGroup ?? null : null),
  request: null, currentSchedule: null, canSubmit: false };
  if (!term) {
    return { ...result, message: 'No academic term has been set up yet. Check back once the term is announced.' };
  }
  if (!schedule?.processedAt) {
    return { ...result, message: 'You need an assigned schedule before you can request a whole-schedule swap. A Coordinator assigns your study group.' };
  }

  const { groups, courseCodes, own } = await findEligibleGroups(term, schedule);
  result.courseCodes = courseCodes;
  result.groups = groups;
  result.currentSchedule = { processedAt: schedule.processedAt, updatedAt: schedule.updatedAt, ...own };

  const request = await SwapRequest.findOne({ student: actor.id, status: 'open' }).lean();
  if (request) result.request = requestView(request);
  result.canSubmit = swapOpen(term) && !result.request;
  result.message = !swapOpen(term)
    ? 'The whole-schedule swap deadline for this term has passed, so no new requests can be submitted.'
    : result.request
      ? 'You already have an active swap request. It is evaluated for matching; you can submit again once it is no longer active.'
      : groups.length
        ? ''
        : 'No other group in this term has exactly the same courses as yours, so there is nothing to swap to right now.';
  return result;
}

export async function createSwapRequest(input, actor) {
  const { profile, term, schedule } = await loadSwapContext(actor);
  if (!term) throw new NotFoundError('No academic term has been set up yet. Check back once the term is announced.');
  if (!schedule?.processedAt) {
    throw new BadRequestError('You need an assigned schedule before you can request a whole-schedule swap. A Coordinator assigns your study group.');
  }
  const assertDeadline = () => {
    if (!swapOpen(term)) {
      throw new ConflictError('The whole-schedule swap deadline for this term has passed, so the request cannot be submitted.');
    }
  };
  assertDeadline();

  const desired = [...input.groupNumbers];
  try {
    return await mongoose.connection.transaction(async (session) => {
      const open = await SwapRequest.findOne({ student: actor.id, status: 'open' }).lean();
      if (open) {
        throw new ConflictError('You already have an active whole-schedule swap request. It includes the groups you chose.');
      }
      // The selected numbers must all be eligible right now, not stale from page load.
      const { groups } = await findEligibleGroups(term, schedule, session);
      const eligible = new Set(groups.map((group) => group.groupNumber));
      const missing = desired.filter((groupNumber) => !eligible.has(groupNumber));
      if (missing.length) {
        throw new BadRequestError(`Group ${missing.join(', ')} is not an eligible swap destination. Reload the eligible groups and choose again.`);
      }
      assertDeadline();
      const [request] = await SwapRequest.create([{
        student: actor.id, term: term._id, currentGroupNumber: profile.studyGroup ?? null,
        desiredGroupNumbers: desired, status: 'open',
      }], { session });
      return { request: requestView(request), message: 'Your whole-schedule swap request was submitted.' };
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ConflictError('You already have an active whole-schedule swap request. It includes the groups you chose.');
    }
    throw error;
  }
}
