// Exit-exam requests (#108). Each handler reads the validated request, calls exitExam.service.js
// and sends { ok: true, data }. No business logic here.
import * as exitExamService from '../services/exitExam.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getExitExamOptions(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await exitExamService.getExitExamOptions(req.params.studentId, req.user));
}

export async function requestExitExam(req, res) {
  sendSuccess(res, await exitExamService.requestExitExam(req.validated, req.user), 201);
}

export async function listMyExitExams(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await exitExamService.listMyExitExams(req.user));
}

export async function listExitExamsForStudent(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await exitExamService.listExitExamsForStudent(req.user));
}

export async function listPendingExitExams(req, res) {
  sendSuccess(res, await exitExamService.listPendingExitExams(req.user));
}

export async function decideExitExam(req, res) {
  sendSuccess(res, await exitExamService.decideExitExam(req.validated, req.user));
}
