import mongoose from 'mongoose';
import { SEAT_MOVE_ACTIONS, SEAT_MOVE_REASON_MAX_LENGTH, SEAT_MOVE_REASON_MIN_LENGTH } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

function objectId(value, message) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

function plainBody(body, keys, message) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !keys.includes(key))) {
    throw new BadRequestError(message);
  }
  return body;
}

export function rejectQuery(req, res, next) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
  next();
}

// Route params shared by the waitlist and seat-management routes.
export function validateIds(req, res, next) {
  const messages = {
    entryId: 'Choose one of your waitlist places.',
    requestId: 'Choose one of your course requests.',
    userId: 'Choose a student.',
    offeringId: 'Choose a course from the list.',
    slotId: 'Choose a group of this course.',
  };
  for (const [name, message] of Object.entries(messages)) {
    if (req.params[name] !== undefined) req.params[name] = objectId(req.params[name], message);
  }
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
  next();
}

// Body: { offering, slot } — the full group to wait for.
export function validateJoinWaitlist(req, res, next) {
  const body = plainBody(req.body, ['offering', 'slot'], 'Send only the course and the group you want to wait for.');
  req.validated = {
    offering: objectId(body.offering, 'Choose a course from the list.'),
    slot: objectId(body.slot, 'Choose a full group of this course.'),
  };
  next();
}

// Body: { offering, fromSlot, student, action, toSlot?, beneficiaryEntry, reason }.
export function validateSeatMove(req, res, next) {
  const body = plainBody(req.body, ['offering', 'fromSlot', 'student', 'action', 'toSlot', 'beneficiaryEntry', 'reason'],
    'Send the group, the student giving up the seat, where they go, the student receiving the seat and a reason.');
  if (!SEAT_MOVE_ACTIONS.includes(body.action)) throw new BadRequestError('Choose whether to move the student to another group or remove them from the course.');
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < SEAT_MOVE_REASON_MIN_LENGTH || reason.length > SEAT_MOVE_REASON_MAX_LENGTH) {
    throw new BadRequestError(`Give a reason of ${SEAT_MOVE_REASON_MIN_LENGTH}–${SEAT_MOVE_REASON_MAX_LENGTH} characters. Both students will see it.`);
  }
  if (body.action === 'removed' && body.toSlot != null) throw new BadRequestError('A removal has no target group.');
  req.validated = {
    offering: objectId(body.offering, 'Choose a course from the list.'),
    fromSlot: objectId(body.fromSlot, 'Choose a group of this course.'),
    student: objectId(body.student, 'Choose the student who gives up the seat.'),
    action: body.action,
    toSlot: body.action === 'moved' ? objectId(body.toSlot, 'Choose the group to move the student to.') : null,
    beneficiaryEntry: objectId(body.beneficiaryEntry, 'The student receiving the seat is missing. Reload the group and try again.'),
    reason,
  };
  next();
}

// Body: { offering, slot, note? } — the group of an unscheduled course to request from the Advisor.
export function validateCourseRequest(req, res, next) {
  const body = plainBody(req.body, ['offering', 'slot', 'note'], 'Send only the course, the group and an optional note.');
  if (body.note != null && (typeof body.note !== 'string' || body.note.trim().length > 500)) {
    throw new BadRequestError('The note must be text of up to 500 characters.');
  }
  req.validated = {
    offering: objectId(body.offering, 'Choose a course from the list.'),
    slot: objectId(body.slot, 'Choose a group of this course.'),
    note: body.note?.trim() || null,
  };
  next();
}

// Body: { status: 'approved' | 'rejected', responseNote? }.
export function validateCourseRequestDecision(req, res, next) {
  const body = plainBody(req.body, ['status', 'responseNote'], 'Send only the decision and an optional response.');
  if (!['approved', 'rejected'].includes(body.status)) throw new BadRequestError('Choose to approve or reject the request.');
  if (body.responseNote != null && (typeof body.responseNote !== 'string' || body.responseNote.trim().length > 500)) {
    throw new BadRequestError('The response must be text of up to 500 characters.');
  }
  req.params.requestId = objectId(req.params.requestId, 'Choose a course request.');
  req.validated = { status: body.status, responseNote: body.responseNote?.trim() || null };
  next();
}
