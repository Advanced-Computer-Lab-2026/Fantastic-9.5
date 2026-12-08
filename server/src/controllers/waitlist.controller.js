// Advising-student group waitlists: read the request, call the service, send { ok: true, data }.
import * as waitlistService from '../services/waitlist.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getOptions(req, res) {
  sendSuccess(res, await waitlistService.getWaitlistOptions(req.user));
}

export async function listMine(req, res) {
  sendSuccess(res, await waitlistService.listMyWaitlists(req.user));
}

export async function join(req, res) {
  sendSuccess(res, await waitlistService.joinWaitlist(req.user, req.validated), 201);
}

export async function leave(req, res) {
  sendSuccess(res, await waitlistService.leaveWaitlist(req.user, req.params.entryId));
}
