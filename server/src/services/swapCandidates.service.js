// #36 open whole-schedule swap requests the signed-in normal student can complete.
// Submission stays in swapRequest.service.js; this file only lists eligible requests.
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { WEEK_DAYS } from '../constants/academicRules.js';
import { loadSwapContext } from './scheduleSwap.service.js';
import { loadOfferings, resolveScheduleEntries } from './scheduleView.service.js';

function codeSet(resolved) {
  return new Set(resolved.courses.map((course) => course.code));
}

// Exact normalized set equality: order does not matter and duplicates cannot
// occur because a course appears at most once in a schedule (model rule).
function sameCodes(left, right) {
  return left.size === right.size && [...left].every((code) => right.has(code));
}

export async function getSwapCandidates(actor) {
  const { profile, term, schedule } = await loadSwapContext(actor);
  const result = {
    weekDays: WEEK_DAYS, currentGroup: null, currentSchedule: null, requests: [], message: '',
    term: term ? { id: String(term._id), academicYear: term.academicYear, season: term.season } : null,
  };
  if (!term) {
    return { ...result, message: 'No academic term has been set up yet. Check back once the term is announced.' };
  }
  if (!schedule?.processedAt) {
    return { ...result,
      message: 'You need an assigned schedule before you can complete another student’s swap. A Coordinator assigns your study group.' };
  }

  // Scopes the query server-side: same term, still open, not my own request, and my
  // fresh group number is among the requester's desired groups (#36 rules 2, 3, 7).
  const open = await SwapRequest.find({ term: term._id, status: 'open', student: { $ne: actor.id },
    desiredGroupNumbers: profile.studyGroup })
    .select('student desiredGroupNumbers').lean();
  if (!open.length) {
    return { ...result, message: 'No open swap requests match your group right now. Check again after more students submit.' };
  }

  const requesterIds = [...new Set(open.map((request) => String(request.student)))];
  const [requesterProfiles, requesterSchedules] = await Promise.all([
    StudentProfile.find({ user: { $in: requesterIds } }).select('user studyGroup').lean(),
    Schedule.find({ student: { $in: requesterIds }, term: term._id }).lean(),
  ]);
  const profileByUser = new Map(requesterProfiles.map((item) => [String(item.user), item]));
  // Both schedules must be processed (rule 6): an unprocessed requester is dropped.
  const scheduleByStudent = new Map(requesterSchedules.filter((item) => item.processedAt)
    .map((item) => [String(item.student), item]));

  // One offerings query resolves the viewer's and every requester's code set.
  const byId = await loadOfferings([schedule, ...scheduleByStudent.values()].flatMap((item) => item.entries));
  const currentSchedule = await resolveScheduleEntries(schedule.entries, byId);
  const viewerCodes = codeSet(currentSchedule);

  const requests = [];
  for (const request of open) {
    const requesterProfile = profileByUser.get(String(request.student));
    const requesterSchedule = scheduleByStudent.get(String(request.student));
    if (!requesterProfile || !requesterSchedule) continue;
    const resolved = await resolveScheduleEntries(requesterSchedule.entries, byId);
    if (!resolved.complete || !sameCodes(viewerCodes, codeSet(resolved))) continue;
    requests.push({
      // Anonymous DTO only: no requester name, email, user id or student id (rule 8).
      id: String(request._id),
      // Freshly derived so late reassignments never surface as stale group numbers.
      currentGroupNumber: requesterProfile.studyGroup ?? request.currentGroupNumber ?? null,
      desiredGroupNumbers: [...request.desiredGroupNumbers],
      schedule: resolved,
    });
  }
  return { ...result, currentGroup: profile.studyGroup ?? null, currentSchedule, requests,
    message: requests.length ? '' : 'No open swap requests match your exact subjects right now. Check again later.' };
}
