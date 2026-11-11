import mongoose from 'mongoose';
import * as service from '../services/mandatoryRemoval.service.js';
import { MANDATORY_REMOVAL_REASON_TYPES, REQUEST_DECISIONS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

function id(value) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError('Choose a valid student, course or request.');
  return value.toLowerCase();
}
function bodyOf(req, keys) {
  if (Object.keys(req.query).length || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)
    || Object.keys(req.body).some((key) => !keys.includes(key))) throw new BadRequestError('The request contains unsupported fields. Reload and try again.');
  return req.body;
}
function note(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 1000) throw new BadRequestError(`${label} is required and must be at most 1000 characters.`);
  return value.trim();
}
export async function getContext(req, res) {
  if (Object.keys(req.query).length) throw new BadRequestError('This view does not accept filters.');
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await service.getRemovalContext(id(req.params.userId), req.user));
}
export async function create(req, res) {
  const body = bodyOf(req, ['courseId', 'reasonType', 'conflictingCourse', 'reason']);
  if (!MANDATORY_REMOVAL_REASON_TYPES.includes(body.reasonType)) throw new BadRequestError('Choose a supported removal reason.');
  const conflictingCourse = body.reasonType === 'restrictedPair' ? id(body.conflictingCourse) : null;
  if (body.reasonType !== 'restrictedPair' && body.conflictingCourse != null) throw new BadRequestError('A second course is used only for restricted-pair requests.');
  sendSuccess(res, await service.requestRemoval(id(req.params.userId), { courseId: id(body.courseId), reasonType: body.reasonType,
    conflictingCourse, reason: note(body.reason, 'A removal reason') }, req.user), 201);
}
export async function decide(req, res) {
  const body = bodyOf(req, ['decision', 'decisionNote', 'expectedVersion', 'confirmRestrictedPair']);
  if (!REQUEST_DECISIONS.includes(body.decision) || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0
    || body.confirmRestrictedPair != null && typeof body.confirmRestrictedPair !== 'boolean') throw new BadRequestError('Choose Approve or Reject and include the current request version.');
  sendSuccess(res, await service.decideRemoval(id(req.params.userId), id(req.params.requestId), {
    decision: body.decision, decisionNote: note(body.decisionNote, 'A response note'), expectedVersion: body.expectedVersion,
    confirmRestrictedPair: body.confirmRestrictedPair === true,
  }, req.user));
}
