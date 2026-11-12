// Advising draft editing: #72 remove a course, #75 view a course's groups, #76/#77 assign or change
// groups, #78 remove a group, #79 validation issues. Handlers validate input, call a service and
// send { ok: true, data }; errors go to the central error handler.
import mongoose from 'mongoose';
import * as advisingScheduleService from '../services/advisingSchedule.service.js';
import * as advisingSlotService from '../services/advisingSlot.service.js';
import * as advisingValidationService from '../services/advisingValidation.service.js';
import * as advisingLifecycleService from '../services/advisingLifecycle.service.js';
import { SLOT_TYPES } from '../constants/academicRules.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';

function objectId(value, message) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

const studentIdOf = (req) => objectId(req.params.userId, 'Choose a valid advising student.');
const courseIdOf = (req) => objectId(req.params.courseId, 'Choose a valid course from the draft.');

function noQuery(req) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
}

// Body must be an object with only the allowed keys and a non-negative integer expectedVersion.
function versionedBody(req, allowedKeys, message) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => key !== 'expectedVersion' && !allowedKeys.includes(key))
    || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    throw new BadRequestError(message);
  }
  return body;
}

function slotType(value) {
  if (!SLOT_TYPES.includes(value)) throw new BadRequestError('Choose a lecture, tutorial or lab group.');
  return value;
}

export async function removeCourse(req, res) {
  noQuery(req);
  const { expectedVersion } = versionedBody(req, [], 'Include the current draft version to remove a course.');
  sendSuccess(res, await advisingScheduleService.removeCourse(studentIdOf(req), courseIdOf(req), expectedVersion, req.user));
}

export async function getCourseSlots(req, res) {
  noQuery(req);
  sendSuccess(res, await advisingSlotService.getCourseSlots(studentIdOf(req), courseIdOf(req), req.user));
}

export async function assignSlots(req, res) {
  noQuery(req);
  const body = versionedBody(req, ['slots'], 'Choose at least one group and include the current draft version.');
  const { slots } = body;
  if (!slots || typeof slots !== 'object' || Array.isArray(slots) || !Object.keys(slots).length) {
    throw new BadRequestError('Choose at least one lecture, tutorial or lab group.');
  }
  const chosen = Object.fromEntries(Object.entries(slots).map(([type, id]) =>
    [slotType(type), objectId(id, `Choose a valid ${type} group.`)]));
  sendSuccess(res, await advisingSlotService.assignSlots(studentIdOf(req), courseIdOf(req), chosen, body.expectedVersion, req.user));
}

export async function removeSlot(req, res) {
  noQuery(req);
  const { expectedVersion } = versionedBody(req, [], 'Include the current draft version to remove a group.');
  sendSuccess(res, await advisingSlotService.removeSlot(studentIdOf(req), courseIdOf(req), slotType(req.params.slotType),
    expectedVersion, req.user));
}

export async function getValidationIssues(req, res) {
  noQuery(req);
  sendSuccess(res, await advisingValidationService.getValidationIssues(studentIdOf(req), req.user));
}

export async function markReadyForReview(req, res) {
  noQuery(req);
  const { expectedVersion } = versionedBody(req, [], 'Include the current schedule version to mark it ready for review.');
  sendSuccess(res, await advisingLifecycleService.markReadyForReview(studentIdOf(req), expectedVersion, req.user));
}

export async function processSchedule(req, res) {
  noQuery(req);
  const { expectedVersion } = versionedBody(req, [], 'Include the current schedule version to process it.');
  sendSuccess(res, await advisingLifecycleService.processSchedule(studentIdOf(req), expectedVersion, req.user));
}

export async function reopenSchedule(req, res) {
  noQuery(req);
  const { expectedVersion, reason } = versionedBody(req, ['reason'], 'Include the current schedule version and a reopening reason.');
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) {
    throw new BadRequestError('Provide a reopening reason of up to 500 characters.');
  }
  sendSuccess(res, await advisingLifecycleService.reopenSchedule(studentIdOf(req), expectedVersion, reason.trim(), req.user));
}
