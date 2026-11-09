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

export function validatePlanStudent(req, res, next) {
  req.params.studentId = objectId(req.params.studentId, 'Choose a valid advising student from the directory.');
  if (Object.keys(req.query).length) throw new BadRequestError('Graduation plan options do not accept query parameters.');
  next();
}

// #103 body: { student, terms: [{ academicYear: '2026/2027', season, courses: [courseId] }] }.
// Shape only; the academic rules are checked in graduationPlan.service.js.
export function validateCreatePlan(req, res, next) {
  const body = req.body;
  if (!plainObject(body) || Object.keys(body).some((key) => !['student', 'terms'].includes(key))) {
    throw new BadRequestError('Submit only the student and the planned terms.');
  }
  const student = objectId(body.student, 'Choose a valid advising student from the directory.');
  if (!Array.isArray(body.terms) || !body.terms.length || body.terms.length > GRADUATION_PLAN_MAX_TERMS) {
    throw new BadRequestError(`Plan between 1 and ${GRADUATION_PLAN_MAX_TERMS} upcoming terms.`);
  }
  const seenTerms = new Set();
  const seenCourses = new Set();
  const terms = body.terms.map((term, index) => {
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
  req.validated = { student, terms };
  next();
}
