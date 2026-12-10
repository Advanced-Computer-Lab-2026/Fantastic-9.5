// Input checks for Schedule Copilot requests. Cleaned values go on req.validated; services never see req.body.
import mongoose from 'mongoose';
import {
  COPILOT_CONSTRAINT_SOURCES, COPILOT_INTERPRET_MAX_CHARS, COPILOT_INTERPRET_MIN_CHARS, COPILOT_MAX_CONSTRAINTS,
  COPILOT_OPTION_IDS, COPILOT_RUN_OUTCOMES, MINUTES_PER_DAY, PREFERENCE_KINDS, WEEK_DAYS,
} from '../constants/academicRules.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';
import { BadRequestError } from '../utils/errors.js';

const TIME_KINDS = ['preferredTimeRange', 'avoidedTimeRange'];

function objectId(value, message) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

function plainObject(value, message) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestError(message);
  return value;
}

function onlyKeys(body, keys, message) {
  if (Object.keys(body).some((key) => !keys.includes(key))) throw new BadRequestError(message);
}

function version(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new BadRequestError('Include the current draft version. Reload the draft and try again.');
  return value;
}

function noQuery(req) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
}

// One constraint as sent back by the Copilot panel (a student preference or one read from their note).
function constraint(raw, index) {
  const fail = (message) => { throw new BadRequestError(`Constraint ${index + 1}: ${message}`); };
  const item = plainObject(raw, `Constraint ${index + 1} is not valid.`);
  const allowed = ['key', 'source', 'priority', 'kind', 'day', 'startMinute', 'endMinute', 'course', 'groupNumber', 'quote', 'enabled'];
  if (Object.keys(item).some((key) => !allowed.includes(key))) fail('it has fields Copilot does not use.');
  if (typeof item.key !== 'string' || !/^(pref|note)-\d{1,2}$/.test(item.key)) fail('it has no valid key.');
  if (!COPILOT_CONSTRAINT_SOURCES.includes(item.source)) fail('choose where it came from.');
  if (!PREFERENCE_KINDS.includes(item.kind)) fail('choose a valid preference type.');
  if (typeof item.enabled !== 'boolean') fail('say whether it is switched on.');
  const result = { key: item.key, source: item.source, kind: item.kind, enabled: item.enabled,
    priority: item.source === 'preference' ? item.priority : null };
  if (item.source === 'preference' && (!Number.isSafeInteger(item.priority) || item.priority < 0)) fail('it needs its priority.');
  const isTime = TIME_KINDS.includes(item.kind);
  const isGroup = item.kind === 'preferredGroup';
  if (!isGroup && (!isTime || (item.day !== null && item.day !== undefined))) {
    if (!WEEK_DAYS.includes(item.day)) fail('choose a teaching day.');
    result.day = item.day;
  }
  if (isTime) {
    const { startMinute: start, endMinute: end } = item;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > MINUTES_PER_DAY || end <= start) {
      fail('enter a time range with the end after the start.');
    }
    result.startMinute = start;
    result.endMinute = end;
  }
  if (isGroup) {
    result.course = objectId(typeof item.course === 'object' && item.course ? item.course._id : item.course, `Constraint ${index + 1}: choose a valid course.`);
    if (!Number.isSafeInteger(item.groupNumber) || item.groupNumber < 1) fail('choose a positive group number.');
    result.groupNumber = item.groupNumber;
  }
  if (item.quote !== undefined && item.quote !== null) {
    if (typeof item.quote !== 'string' || item.quote.length > 200) fail('its quote is too long.');
    result.quote = item.quote.trim();
  }
  return result;
}

export function validateStudentParam(req, res, next) {
  noQuery(req);
  req.validated = { ...req.validated, studentId: objectId(req.params.studentId, 'Choose a valid advising student.') };
  next();
}

export function validateRunParam(req, res, next) {
  noQuery(req);
  req.validated = { ...req.validated, runId: objectId(req.params.runId, 'Choose a valid Copilot run.') };
  next();
}

export function validateEmptyBody(req, res, next) {
  if (req.body && (typeof req.body !== 'object' || Object.keys(req.body).length)) throw new BadRequestError('This request does not take a body.');
  next();
}

export function validateGenerate(req, res, next) {
  const body = plainObject(req.body, 'Send the draft version, the course setting and the constraints.');
  onlyKeys(body, ['expectedVersion', 'keepExistingCourses', 'constraints'], 'Send only the draft version, the course setting and the constraints.');
  if (typeof body.keepExistingCourses !== 'boolean') throw new BadRequestError('Say whether to keep the courses already in the draft.');
  if (!Array.isArray(body.constraints) || body.constraints.length > COPILOT_MAX_CONSTRAINTS) {
    throw new BadRequestError(`Send at most ${COPILOT_MAX_CONSTRAINTS} constraints.`);
  }
  const constraints = body.constraints.map(constraint);
  if (new Set(constraints.map((item) => item.key)).size !== constraints.length) throw new BadRequestError('Each constraint must appear once.');
  req.validated = { ...req.validated, expectedVersion: version(body.expectedVersion),
    keepExistingCourses: body.keepExistingCourses, constraints };
  next();
}

export function validateApply(req, res, next) {
  const body = plainObject(req.body, 'Choose an option and include the current draft version.');
  onlyKeys(body, ['optionId', 'expectedVersion'], 'Send only the option and the draft version.');
  if (!COPILOT_OPTION_IDS.includes(body.optionId)) throw new BadRequestError('Choose option A, B or C.');
  req.validated = { ...req.validated, optionId: body.optionId, expectedVersion: version(body.expectedVersion) };
  next();
}

// Student preference assistant (C1): the student's own words.
export function validateInterpretText(req, res, next) {
  noQuery(req);
  const body = plainObject(req.body, 'Describe your preferences in a few words.');
  onlyKeys(body, ['text'], 'Send only the text to interpret.');
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length < COPILOT_INTERPRET_MIN_CHARS) throw new BadRequestError('Describe your preferences in a few more words.');
  if (text.length > COPILOT_INTERPRET_MAX_CHARS) throw new BadRequestError(`Keep the description under ${COPILOT_INTERPRET_MAX_CHARS} characters.`);
  req.validated = { text };
  next();
}

// Copilot activity list (Coordinator): optional search, outcome and page.
export function validateActivityQuery(req, res, next) {
  const { search = '', outcome = '', page = '1', ...rest } = req.query;
  if (Object.keys(rest).length) throw new BadRequestError('Use only search, outcome and page to filter Copilot activity.');
  if (typeof search !== 'string' || search.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Keep the search under ${SEARCH_MAX_LENGTH} characters.`);
  if (outcome !== '' && !COPILOT_RUN_OUTCOMES.includes(outcome)) throw new BadRequestError('Choose a valid outcome.');
  if (typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page)) throw new BadRequestError('Choose a valid page.');
  req.validated = { search: search.trim(), outcome, page: Number(page) };
  next();
}
