// #38: my submitted or completed whole-schedule swap requests, their group details
// and statuses. Read-only history: the session user is the only source of identity,
// so no student, request or term identifier is ever accepted from the client.
import { SwapRequest } from '../models/SwapRequest.js';
import { SWAP_REQUEST_STATUSES, SWAP_REQUEST_STATUS_LABELS } from '../constants/academicRules.js';
import { loadNormalStudentProfile } from './scheduleSwap.service.js';
import { expireSwapRequests } from './swapExpiry.service.js';

// Anonymous DTO for the student's own request. The partner is never identified:
// `completedWith` and `statusChangedBy` stay on the server.
function historyView(request) {
  return {
    id: String(request._id),
    status: request.status,
    statusLabel: SWAP_REQUEST_STATUS_LABELS[request.status] ?? request.status,
    term: request.term
      ? { id: String(request.term._id ?? request.term), academicYear: request.term.academicYear ?? null, season: request.term.season ?? null }
      : null,
    submittedAt: request.createdAt ?? null,
    statusChangedAt: request.statusChangedAt ?? null,
    currentGroupNumber: request.currentGroupNumber ?? null,
    desiredGroupNumbers: [...(request.desiredGroupNumbers ?? [])],
    newGroupNumber: request.newGroupNumber ?? null,
  };
}

// Every request the signed-in normal student ever submitted, newest first, across
// terms: closed requests are history and are never hard-deleted.
export async function getMySwapRequestHistory(actor) {
  await loadNormalStudentProfile(actor);
  // Show Expired as soon as the deadline passes, without waiting for the next worker check.
  await expireSwapRequests({ student: actor.id });

  const requests = await SwapRequest.find({ student: actor.id })
    .populate('term', 'academicYear season')
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const visible = requests.filter((request) => SWAP_REQUEST_STATUSES.includes(request.status));
  return {
    requests: visible.map(historyView),
    message: visible.length
      ? ''
      : 'You have not submitted any whole-schedule swap requests yet. Submit one from the "Your swap request" tab.',
  };
}
