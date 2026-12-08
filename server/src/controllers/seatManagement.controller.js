// Coordinator graduation-priority seating: read the request, call the service, send { ok: true, data }.
import * as seatPriorityService from '../services/seatPriority.service.js';
import { sendSuccess } from '../utils/response.js';

export async function listOfferings(req, res) {
  sendSuccess(res, await seatPriorityService.listSeatOfferings(req.user));
}

export async function getGroup(req, res) {
  sendSuccess(res, await seatPriorityService.getGroupRoster(req.params.offeringId, req.params.slotId, req.user));
}

export async function move(req, res) {
  sendSuccess(res, await seatPriorityService.moveForPriority(req.validated, req.user), 201);
}
