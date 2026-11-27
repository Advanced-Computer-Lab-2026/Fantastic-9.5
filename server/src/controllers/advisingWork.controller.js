import mongoose from 'mongoose';
import { SLOT_TYPES, BACHELOR_PROJECT_SEASONS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import * as info from '../services/advisingInfo.service.js';
import * as slots from '../services/slotChange.service.js';

function id(value) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError('Choose a valid record.');
  return value;
}
function choice(value, options) {
  if (!options.includes(value)) throw new BadRequestError('Choose one of: ' + options.join(', '));
  return value;
}
function note(value) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.trim().length > 500) throw new BadRequestError('The note must be text of up to 500 characters.');
  return value.trim() || null;
}
export async function details(req, res) { sendSuccess(res, await info.advisingInfo(id(req.params.userId))); }
export async function project(req, res) { sendSuccess(res, await info.addProject(id(req.params.userId), choice(req.body?.season, BACHELOR_PROJECT_SEASONS), req.user)); }
export async function pending(req, res) { sendSuccess(res, await slots.pending(id(req.params.userId), req.user)); }
export async function submit(req, res) {
  const body = req.body ?? {};
  sendSuccess(res, await slots.submitChange(req.user, { offering: id(body.offering), currentSlot: id(body.currentSlot),
    slotType: choice(body.slotType, SLOT_TYPES), preferenceNote: note(body.preferenceNote) }), 201);
}
export async function preview(req, res) {
  sendSuccess(res, await slots.previewOwnSlot(req.user, {
    offering: id(req.params.offering), currentSlot: id(req.params.slot),
    slotType: choice(req.params.type, SLOT_TYPES),
  }));
}
export async function compare(req, res) { sendSuccess(res, await slots.compare(id(req.params.id), req.user)); }
export async function decide(req, res) {
  const status = choice(req.body?.status, ['approved', 'rejected']);
  sendSuccess(res, await slots.decide(id(req.params.id), req.user, status, status === 'approved' ? id(req.body.replacementSlot) : null, note(req.body.responseNote)));
}
