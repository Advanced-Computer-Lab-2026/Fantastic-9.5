import * as templateService from '../services/scheduleTemplate.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getTemplateOptions(req, res) {
  sendSuccess(res, await templateService.getTemplateOptions(req.validated, req.user));
}

export async function createTemplate(req, res) {
  sendSuccess(res, await templateService.createTemplate(req.validated, req.user), 201);
}
