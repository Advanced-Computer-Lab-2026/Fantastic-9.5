import * as scheduleService from '../services/schedule.service.js';
import * as scheduleViewService from '../services/scheduleView.service.js';
import * as scheduleSwapService from '../services/scheduleSwap.service.js';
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

export async function getStudentSchedule(req, res) {
  sendSuccess(res, await scheduleViewService.getStudentSchedule(req.studentId, req.user));
}
