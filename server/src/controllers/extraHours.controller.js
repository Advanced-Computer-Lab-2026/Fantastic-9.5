// Extra credit hours controller (#83, #87, #95)
import * as extraHoursService from '../services/extraHours.service.js';
import { sendSuccess } from '../utils/response.js';

// Get eligibility options & allowances for an advising student
export async function getOptions(req, res) {
  const { studentId } = req.params;
  const termId = req.query.termId;
  const options = await extraHoursService.getStudentEligibility(studentId, termId);
  sendSuccess(res, options);
}

// Calculate itemized pricing preview for candidate courses
export async function previewPricing(req, res) {
  const { studentId } = req.params;
  const { courseIds } = req.body;
  const preview = await extraHoursService.calculateItemizedPricing(studentId, courseIds);
  sendSuccess(res, preview);
}

// #83 Request extra credit hours (Advisor)
export async function requestExtraHours(req, res) {
  const { studentId } = req.params;
  const { termId, courseIds } = req.body;
  const request = await extraHoursService.requestExtraHours(studentId, { termId, courseIds }, req.user);
  sendSuccess(res, request, 201);
}

// #87 Coordinator approve or reject
export async function decideRequest(req, res) {
  const { requestId } = req.params;
  const { decision, decisionNote } = req.body;
  const decided = await extraHoursService.decideExtraHoursRequest(requestId, { decision, decisionNote }, req.user);
  sendSuccess(res, decided);
}

// #95 View all extra-hours requests for a student
export async function getRequests(req, res) {
  const { studentId } = req.params;
  const requests = await extraHoursService.getExtraHoursRequests(studentId, req.user);
  sendSuccess(res, requests);
}

// Cancel an approved request
export async function cancelRequest(req, res) {
  const { requestId } = req.params;
  const { reason } = req.body;
  const cancelled = await extraHoursService.cancelApprovedRequest(requestId, reason, req.user);
  sendSuccess(res, cancelled);
}
