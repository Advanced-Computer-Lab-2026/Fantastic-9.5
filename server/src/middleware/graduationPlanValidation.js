import { GRADUATION_PLAN_MAX_TERMS, TERM_SEASONS } from '../constants/academicRules.js';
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

// Shape of the planned terms: [{ academicYear: '2026/2027', season, courses: [courseId] }].
// The academic rules themselves are checked in graduationPlan.service.js.
function parseTerms(value) {
  if (!Array.isArray(value) || !value.length || value.length > GRADUATION_PLAN_MAX_TERMS) {
    throw new BadRequestError(`Plan between 1 and ${GRADUATION_PLAN_MAX_TERMS} upcoming terms.`);
  }
  const seenTerms = new Set();
  const seenCourses = new Set();
  return value.map((term, index) => {
    const fail = (message) => { throw new BadRequestError(`Planned term ${index + 1}: ${message}`); };
    if (!plainObject(term) || Object.keys(term).some((key) => !['academicYear', 'season', 'courses'].includes(key))) {
      fail('include only its academic year, season and courses.');
    }
    const { academicYear, season, courses } = term;
    if (typeof academicYear !== 'string' || !/^\d{4}\/\d{4}$/.test(academicYear)
      || Number(academicYear.slice(5)) !== Number(academicYear.slice(0, 4)) + 1) {
      fail('choose an academic year such as 2026/2027.');
    }
    if (!TERM_SEASONS.includes(season)) fail('choose Winter, Spring or Summer.');
    if (seenTerms.has(`${academicYear}:${season}`)) fail('this term is already in the plan.');
    seenTerms.add(`${academicYear}:${season}`);
    if (!Array.isArray(courses) || !courses.length || courses.length > MAX_COURSES_PER_TERM) {
      fail(`assign between 1 and ${MAX_COURSES_PER_TERM} courses, or leave the term out.`);
    }
    return {
      academicYear, season,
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

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// #111 filters and #112 search the submitted-plan list; validate before the service receives the query.
export function validateSubmittedPlanFilters(req, res, next) {
  const allowedKeys = ['search', 'status', 'advisor', 'fromDate', 'toDate'];
  if (Object.keys(req.query).some((key) => !allowedKeys.includes(key))) {
    throw new BadRequestError('Use only search, status, advisor, fromDate and toDate to filter graduation plans.');
  }
  const { search = '', status = '', advisor, fromDate, toDate } = req.query;
  if (typeof search !== 'string' || typeof status !== 'string') {
    throw new BadRequestError('Enter one search value and one graduation-plan status.');
  }
  const statuses = req.user.role === 'coordinator'
    ? ['awaiting_decision', 'accepted']
    : ['awaiting_decision', 'accepted', 'rejected'];
  if (status && !statuses.includes(status)) {
    throw new BadRequestError('Choose a status available in your graduation-plan list.');
  }
  const validatedAdvisor = advisor === undefined ? undefined
    : objectId(advisor, 'Choose an Advisor from the submitted graduation plans.');
  if (fromDate !== undefined && !validDate(fromDate)) {
    throw new BadRequestError('Enter a valid start date for the submission date range.');
  }
  if (toDate !== undefined && !validDate(toDate)) {
    throw new BadRequestError('Enter a valid end date for the submission date range.');
  }
  if (fromDate && toDate && fromDate > toDate) {
    throw new BadRequestError('The start date must not be after the end date.');
  }
  req.validated = {
    search: search.trim(),
    status,
    ...(validatedAdvisor ? { advisor: validatedAdvisor } : {}),
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
  };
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
