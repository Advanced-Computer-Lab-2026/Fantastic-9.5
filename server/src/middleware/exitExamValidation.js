import mongoose from 'mongoose';
import { EXIT_EXAM_REASONS } from '../constants/academicRules.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { BadRequestError } from '../utils/errors.js';

// Long enough to say why the course cannot be placed in an upcoming term.
const MIN_REASON_LENGTH = 15;
const MAX_REASON_LENGTH = ExitExamRequest.schema.path('reason').options.maxlength;

function objectId(value, message) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

export function validateExitExamStudent(req, res, next) {
  req.params.studentId = objectId(req.params.studentId, 'Choose a valid advising student from the directory.');
  if (Object.keys(req.query).length) throw new BadRequestError('Exit-exam options do not accept query parameters.');
  next();
}

// #108 body: { student, course, reasonType, reason }.
export function validateExitExamRequest(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['student', 'course', 'reasonType', 'reason'].includes(key))) {
    throw new BadRequestError('Submit only the student, the failed course and why it cannot be placed.');
  }
  if (!EXIT_EXAM_REASONS.includes(body.reasonType)) {
    throw new BadRequestError('Choose why the course cannot be placed in an upcoming Winter, Spring or Summer term.');
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < MIN_REASON_LENGTH || reason.length > MAX_REASON_LENGTH) {
    throw new BadRequestError(`Explain in ${MIN_REASON_LENGTH}–${MAX_REASON_LENGTH} characters why the course cannot be repeated before graduation.`);
  }
  req.validated = {
    student: objectId(body.student, 'Choose a valid advising student from the directory.'),
    course: objectId(body.course, 'Choose the student’s remaining failed course.'),
    reasonType: body.reasonType,
    reason,
  };
  next();
}
