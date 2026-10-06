import * as preferenceService from '../services/preference.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMine(req, res) {
  sendSuccess(res, await preferenceService.getMyPreferences(req.termId, req.user));
}

export async function saveMine(req, res) {
  sendSuccess(res, await preferenceService.saveMyPreferences(req.validated, req.user));
}
