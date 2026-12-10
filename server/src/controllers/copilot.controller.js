// Schedule Copilot for Advisors and Coordinators. Input is checked in middleware/copilotValidation.js.
import * as copilotService from '../services/copilot.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getContext(req, res) {
  sendSuccess(res, await copilotService.getCopilotContext(req.validated.studentId, req.user));
}

export async function readNote(req, res) {
  sendSuccess(res, await copilotService.readNoteConstraints(req.validated.studentId, req.user));
}

export async function generate(req, res) {
  const { studentId, expectedVersion, keepExistingCourses, constraints } = req.validated;
  sendSuccess(res, await copilotService.generateRun(studentId, { expectedVersion, keepExistingCourses, constraints }, req.user), 201);
}

export async function getRun(req, res) {
  sendSuccess(res, await copilotService.getRun(req.validated.runId, req.user));
}

export async function apply(req, res) {
  const { runId, optionId, expectedVersion } = req.validated;
  sendSuccess(res, await copilotService.applyRun(runId, { optionId, expectedVersion }, req.user));
}
