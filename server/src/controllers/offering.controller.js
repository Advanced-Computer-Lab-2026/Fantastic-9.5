import { sendSuccess } from '../utils/response.js';
import * as offeringService from '../services/offering.service.js';
import * as duplicationService from '../services/offeringDuplication.service.js';

export async function listOfferings(req, res) {
  sendSuccess(res, await offeringService.listOfferings(req.filters));
}

export async function listInstructorSuggestions(req, res) {
  sendSuccess(res, await offeringService.listInstructorSuggestions());
}

export async function getCourseRequirements(req, res) {
  sendSuccess(res, await offeringService.getCourseRequirements(req.params.courseId));
}

export async function getOffering(req, res) {
  sendSuccess(res, await offeringService.getOffering(req.params.offeringId));
}

export async function createOffering(req, res) {
  sendSuccess(res, await offeringService.createOffering(req.body), 201);
}

export async function updateOffering(req, res) {
  sendSuccess(res, await offeringService.updateOffering(req.params.offeringId, req.body));
}

export async function setPublication(req, res) {
  sendSuccess(res, await offeringService.setPublication(req.params.offeringId, req.body.isPublished));
}

export async function deleteOffering(req, res) {
  sendSuccess(res, await offeringService.deleteOffering(req.params.offeringId));
}

export async function addSlot(req, res) {
  sendSuccess(res, await offeringService.addSlot(req.params.offeringId, req.body), 201);
}

export async function updateSlot(req, res) {
  sendSuccess(res, await offeringService.updateSlot(req.params.offeringId, req.params.slotId, req.body));
}

export async function deleteSlot(req, res) {
  sendSuccess(res, await offeringService.deleteSlot(req.params.offeringId, req.params.slotId));
}

export async function duplicateOfferings(req, res) {
  sendSuccess(res, await duplicationService.duplicateOfferings(req.body), 201);
}
