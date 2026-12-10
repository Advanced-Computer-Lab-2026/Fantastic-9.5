// Office hours (#98): read the request, call the service, send { ok: true, data }.
import * as publishService from '../services/officeHoursPublish.service.js';
import * as bookingService from '../services/officeHoursBooking.service.js';
import { sendSuccess } from '../utils/response.js';

export async function publishBlock(req, res) {
  sendSuccess(res, await publishService.publishBlock(req.user, req.validated), 201);
}

export async function listMyBlocks(req, res) {
  sendSuccess(res, await publishService.listMyBlocks(req.user));
}

export async function deleteBlock(req, res) {
  sendSuccess(res, await publishService.deleteBlock(req.user, req.params.id));
}

export async function setSlotBlock(req, res) {
  sendSuccess(res, await publishService.setSlotBlock(req.user, req.params.id, req.validated));
}

export async function listAdvisors(req, res) {
  sendSuccess(res, await bookingService.listOfficeHourAdvisors());
}

export async function listSlots(req, res) {
  sendSuccess(res, await bookingService.listSlots(req.user, req.validated));
}

export async function bookSlot(req, res) {
  sendSuccess(res, await bookingService.bookSlot(req.user, req.params.id, req.validated), 201);
}
