import { GRADUATION_PLAN_MAX_TERMS, TERM_SEASONS } from '../constants/academicRules.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';
import { BadRequestError } from '../utils/errors.js';

const OBJECT_ID = /^[a-f\d]{24}$/i;
// No real term holds more courses than this; it only bounds the request size.
const MAX_COURSES_PER_TERM = 20;

function objectId(value, message) {
  if (typeof value !== 'string' || !OBJECT_ID.test(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

function plainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function onlyKeys(body, keys, message) {
  if (!plainObject(body) || Object.keys(body).some((key) => !keys.includes(key))) throw new BadRequestError(message);
}

// Shape of the planned terms: [{ academicYear: '2026/2027', season, courses: [courseId], locked? }].
// The academic rules themselves are checked in graduationPlan.service.js. A suggestion request may
// send no terms, and locked stops without courses (`allowEmpty`).
function parseTerms(value, { allowEmpty = false } = {}) {
  if (!Array.isArray(value) || (!allowEmpty && !value.length) || value.length > GRADUATION_PLAN_MAX_TERMS) {
    throw new BadRequestError(`Plan between 1 and ${GRADUATION_PLAN_MAX_TERMS} upcoming terms.`);
  }
  const seenTerms = new Set();
  const seenCourses = new Set();
  return value.map((term, index) => {
    const fail = (message) => { throw new BadRequestError(`Planned term ${index + 1}: ${message}`); };
    if (!plainObject(term) || Object.keys(term).some((key) => !['academicYear', 'season', 'courses', 'locked'].includes(key))) {
      fail('include only its academic year, season, courses and lock.');
    }
    const { academicYear, season, courses, locked = false } = term;
    if (typeof locked !== 'boolean') fail('the lock must be true or false.');
    if (typeof academicYear !== 'string' || !/^\d{4}\/\d{4}$/.test(academicYear)
      || Number(academicYear.slice(5)) !== Number(academicYear.slice(0, 4)) + 1) {
      fail('choose an academic year such as 2026/2027.');
    }
    if (!TERM_SEASONS.includes(season)) fail('choose Winter, Spring or Summer.');
    if (seenTerms.has(`${academicYear}:${season}`)) fail('this term is already in the plan.');
    seenTerms.add(`${academicYear}:${season}`);
    const minCourses = allowEmpty && locked ? 0 : 1;
    if (!Array.isArray(courses) || courses.length < minCourses || courses.length > MAX_COURSES_PER_TERM) {
      fail(`assign between 1 and ${MAX_COURSES_PER_TERM} courses, or leave the term out.`);
    }
    return {
      academicYear, season, ...(locked ? { locked } : {}),
      courses: courses.map((course) => {
        const id = objectId(course, `Planned term ${index + 1}: choose courses from the remaining-course list.`);
        if (seenCourses.has(id)) fail('a course can be planned in one term only.');
        seenCourses.add(id);
        return id;
      }),
    };
  });
}

export function validatePlanStudent(req, res, next) {
  req.params.studentId = objectId(req.params.studentId, 'Choose a valid advising student from the directory.');
  if (Object.keys(req.query).length) throw new BadRequestError('Graduation plan options do not accept query parameters.');
  next();
}

// #103 body: { student, terms }.
export function validateCreatePlan(req, res, next) {
  onlyKeys(req.body, ['student', 'terms'], 'Submit only the student and the planned terms.');
  req.validated = {
    student: objectId(req.body.student, 'Choose a valid advising student from the directory.'),
    terms: parseTerms(req.body.terms),
  };
  next();
}

// #104 body: { terms, expectedVersion }. The student and creator come from the stored plan.
export function validateUpdatePlan(req, res, next) {
  req.params.planId = objectId(req.params.planId, 'Open a valid graduation plan from the student directory.');
  onlyKeys(req.body, ['terms', 'expectedVersion'], 'Submit only the planned terms and the plan version you edited.');
  if (!Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 0) {
    throw new BadRequestError('Reload the plan to get its current version before saving.');
  }
  req.validated = { terms: parseTerms(req.body.terms), expectedVersion: req.body.expectedVersion };
  next();
}

// #105: DELETE /:planId?expectedVersion=N
export function validateDeletePlan(req, res, next) {
  req.params.planId = objectId(req.params.planId, 'Open a valid graduation plan from the student directory.');
  const { expectedVersion, ...rest } = req.query;
  const version = Number(expectedVersion);
  if (Object.keys(rest).length || typeof expectedVersion !== 'string' || !/^\d+$/.test(expectedVersion) || !Number.isSafeInteger(version)) {
    throw new BadRequestError('Reload the plan to get its current version before deleting it.');
  }
  req.validated = { expectedVersion: version };
  next();
}

// #107 body: { expectedVersion }. The terms submitted are the ones already saved.
export function validateSubmitPlan(req, res, next) {
  req.params.planId = objectId(req.params.planId, 'Open a valid graduation plan from the student directory.');
  onlyKeys(req.body, ['expectedVersion'], 'Submit only the plan version you reviewed.');
  if (!Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 0) {
    throw new BadRequestError('Reload the plan to get its current version before submitting it.');
  }
  req.validated = { expectedVersion: req.body.expectedVersion };
  next();
}

export function validatePlanDecision(req, res, next) {
  req.params.planId = objectId(req.params.planId, 'Open a valid submitted graduation plan.');
  onlyKeys(req.body, ['decision', 'responseNote', 'expectedVersion'], 'Submit only the decision, response note and plan version.');
  if (!['accepted', 'rejected'].includes(req.body.decision)) throw new BadRequestError('Choose accept or reject.');
  const responseNote = typeof req.body.responseNote === 'string' ? req.body.responseNote.trim() : '';
  if (!responseNote || responseNote.length > 1000) throw new BadRequestError('A response note of up to 1000 characters is required.');
  if (!Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 0) {
    throw new BadRequestError('Reload the plan before deciding it.');
  }
  req.validated = { planId: req.params.planId, decision: req.body.decision, responseNote, expectedVersion: req.body.expectedVersion };
  next();
}

// Suggestion body: { terms } — the planner's current stops (may be empty); locked stops keep their courses.
export function validateSuggestPlan(req, res, next) {
  req.params.studentId = objectId(req.params.studentId, 'Choose a valid advising student from the directory.');
  onlyKeys(req.body, ['terms'], 'Send only the planner’s current terms.');
  req.validated = { terms: parseTerms(req.body.terms ?? [], { allowEmpty: true }) };
  next();
}

const LIST_STATUSES = ['awaiting_decision', 'accepted', 'rejected'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// #110–#112 query: ?status=&advisor=&submittedFrom=YYYY-MM-DD&submittedTo=YYYY-MM-DD&q=
export function validateSubmittedPlansQuery(req, res, next) {
  const { status, advisor, submittedFrom, submittedTo, q, ...rest } = req.query;
  if (Object.keys(rest).length) throw new BadRequestError('Filter submitted plans only by status, Advisor, submission date or search text.');
  if ([status, advisor, submittedFrom, submittedTo, q].some((value) => value !== undefined && typeof value !== 'string')) {
    throw new BadRequestError('Use each filter once.');
  }
  if (status && !LIST_STATUSES.includes(status)) throw new BadRequestError('Choose a status from the list.');
  for (const day of [submittedFrom, submittedTo]) {
    if (day && (!DAY.test(day) || Number.isNaN(new Date(`${day}T00:00:00Z`).getTime()))) {
      throw new BadRequestError('Enter submission dates as YYYY-MM-DD.');
    }
  }
  if (submittedFrom && submittedTo && submittedFrom > submittedTo) {
    throw new BadRequestError('The “submitted from” date must be on or before the “submitted to” date.');
  }
  const search = q?.trim() ?? '';
  if (search.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Search with at most ${SEARCH_MAX_LENGTH} characters.`);
  req.validated = {
    status: status || null,
    advisor: advisor ? objectId(advisor, 'Choose an Advisor from the list.') : null,
    submittedFrom: submittedFrom || null,
    submittedTo: submittedTo || null,
    q: search,
  };
  next();
}
