// Course requests: a student asks their Advisor for a group of an unscheduled course; the Advisor decides.
import * as courseRequestService from '../services/courseRequest.service.js';
import { sendSuccess } from '../utils/response.js';

export async function submit(req, res) {
  sendSuccess(res, await courseRequestService.submitCourseRequest(req.user, req.validated), 201);
}

export async function withdraw(req, res) {
  sendSuccess(res, await courseRequestService.withdrawCourseRequest(req.user, req.params.requestId));
}

export async function listPending(req, res) {
  sendSuccess(res, await courseRequestService.listPendingForStudent(req.params.userId, req.user));
}

export async function decide(req, res) {
  sendSuccess(res, await courseRequestService.decideCourseRequest(req.params.requestId, req.user,
    req.validated.status, req.validated.responseNote));
}
