import { sendSuccess } from '../utils/response.js';
import * as termService from '../services/term.service.js';

export async function listTerms(req, res) {
  sendSuccess(res, await termService.listTerms());
}

export async function createTerm(req, res) {
  sendSuccess(res, await termService.createTerm(req.body), 201);
}

export async function updateTerm(req, res) {
  sendSuccess(res, await termService.updateTerm(req.params.termId, req.body));
}
