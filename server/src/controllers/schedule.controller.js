import * as scheduleService from '../services/schedule.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getAssignmentOptions(req, res) {
  sendSuccess(res, await scheduleService.getGroupAssignmentOptions(req.studentId, req.termId, req.user));
}

export async function assignGroup(req, res) {
  sendSuccess(res, await scheduleService.assignStandardGroup(req.studentId, req.validated, req.user));
}
