// Copilot activity (Coordinator). Input is checked in middleware/copilotValidation.js.
import * as activityService from '../services/copilotActivity.service.js';
import { sendSuccess } from '../utils/response.js';

export async function list(req, res) {
  sendSuccess(res, await activityService.listCopilotActivity(req.validated, req.user));
}

export async function details(req, res) {
  sendSuccess(res, await activityService.getCopilotActivityRun(req.validated.runId, req.user));
}
