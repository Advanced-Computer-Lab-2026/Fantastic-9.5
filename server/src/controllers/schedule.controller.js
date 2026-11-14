import * as scheduleService from '../services/schedule.service.js';
import * as scheduleViewService from '../services/scheduleView.service.js';
import * as scheduleSwapService from '../services/scheduleSwap.service.js';
import * as swapRequestService from '../services/swapRequest.service.js';
import * as swapHistoryService from '../services/swapHistory.service.js';
import * as swapCandidatesService from '../services/swapCandidates.service.js';
import * as swapCompletionService from '../services/swapCompletion.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getAssignmentOptions(req, res) {
  sendSuccess(res, await scheduleService.getGroupAssignmentOptions(req.studentId, req.termId, req.user));
}

export async function assignGroup(req, res) {
  sendSuccess(res, await scheduleService.assignStandardGroup(req.studentId, req.validated, req.user));
}

export async function getMySchedule(req, res) {
  sendSuccess(res, await scheduleViewService.getStudentSchedule(req.user.id, req.user));
}

export async function getSwapOptions(req, res) {
  sendSuccess(res, await scheduleSwapService.getSwapOptions(req.user));
}

export async function getMySwapRequest(req, res) {
  sendSuccess(res, await swapRequestService.getMySwapRequest(req.user));
}

export async function createSwapRequest(req, res) {
  sendSuccess(res, await swapRequestService.createSwapRequest(req.validated, req.user), 201);
}

export async function withdrawSwapRequest(req, res) {
  sendSuccess(res, await swapRequestService.withdrawSwapRequest(req.user));
}

// #38: the student's own whole-schedule swap requests, their group details and statuses.
export async function getMySwapRequestHistory(req, res) {
  sendSuccess(res, await swapHistoryService.getMySwapRequestHistory(req.user));
}

export async function getSwapCandidates(req, res) {
  sendSuccess(res, await swapCandidatesService.getSwapCandidates(req.user));
}

export async function completeSwapRequest(req, res) {
  sendSuccess(res, await swapCompletionService.completeSwapRequest(req.validated, req.user));
}

export async function getStudentSchedule(req, res) {
  sendSuccess(res, await scheduleViewService.getStudentSchedule(req.studentId, req.user));
}
