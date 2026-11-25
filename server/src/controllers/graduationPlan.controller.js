// Graduation plans (#103 create, #104 update, #105 delete, #107 submit). Each handler reads the validated request, calls
// graduationPlan.service.js and sends { ok: true, data }. No business logic here.
import * as graduationPlanService from '../services/graduationPlan.service.js';
import { suggestPlan as suggestPlanService } from '../services/graduationPlanSuggestion.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getPlanningOptions(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await graduationPlanService.getPlanningOptions(req.params.studentId, req.user));
}

export async function createPlan(req, res) {
  const { student, terms } = req.validated;
  sendSuccess(res, await graduationPlanService.createPlan(student, terms, req.user), 201);
}

export async function updatePlan(req, res) {
  sendSuccess(res, await graduationPlanService.updatePlan(req.params.planId, req.validated, req.user));
}

export async function deletePlan(req, res) {
  sendSuccess(res, await graduationPlanService.deletePlan(req.params.planId, req.validated.expectedVersion, req.user));
}

export async function submitPlan(req, res) {
  sendSuccess(res, await graduationPlanService.submitPlan(req.params.planId, req.validated.expectedVersion, req.user));
}

export async function listPendingPlans(req, res) {
  sendSuccess(res, await graduationPlanService.listPendingPlans(req.user));
}

export async function listSubmittedPlans(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await graduationPlanService.listSubmittedPlans(req.user, req.validated));
}

export async function listPlanAdvisors(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await graduationPlanService.listPlanAdvisors(req.user));
}

export async function suggestPlan(req, res) {
  sendSuccess(res, await suggestPlanService(req.params.studentId, req.validated.terms, req.user));
}

export async function getMyAcceptedPlan(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await graduationPlanService.getMyAcceptedPlan(req.user));
}

export async function decidePlan(req, res) {
  sendSuccess(res, await graduationPlanService.decidePlan(req.validated, req.user));
}
