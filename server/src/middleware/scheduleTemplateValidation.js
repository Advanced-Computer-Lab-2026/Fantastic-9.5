import { MAJORS, MIN_SEMESTER, MAX_SEMESTER, SLOT_TYPES } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

function objectId(value, label) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new BadRequestError(`Choose a valid ${label}.`);
  }
  return value.toLowerCase();
}

function validateScope(input) {
  const term = objectId(input.term, 'academic term');
  if (!MAJORS.includes(input.major)) throw new BadRequestError('Choose a valid major.');
  if (!Number.isInteger(input.semester) || input.semester < MIN_SEMESTER || input.semester > MAX_SEMESTER) {
    throw new BadRequestError(`Semester must be a whole number from ${MIN_SEMESTER} to ${MAX_SEMESTER}.`);
  }
  return { term, major: input.major, semester: input.semester };
}

export function validateTemplateOptions(req, res, next) {
  const query = req.query;
  if (Object.keys(query).some((key) => !['term', 'major', 'semester'].includes(key))) {
    throw new BadRequestError('Use only term, major and semester to filter offerings.');
  }
  if (Object.keys(query).length === 0) req.validated = {};
  else {
    if (typeof query.semester !== 'string' || !/^\d+$/.test(query.semester)) {
      throw new BadRequestError('Choose a valid semester.');
    }
    req.validated = validateScope({ ...query, semester: Number(query.semester) });
  }
  next();
}

export function validateCreateTemplate(req, res, next) {
  const input = req.body;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestError('Enter the template details.');
  }
  const allowed = ['term', 'major', 'semester', 'groupNumber', 'entries'];
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new BadRequestError('Only term, major, semester, study group and course slots can be submitted.');
  }
  const scope = validateScope(input);
  if (!Number.isSafeInteger(input.groupNumber) || input.groupNumber < 1) {
    throw new BadRequestError('Study group must be a positive whole number.');
  }
  if (!Array.isArray(input.entries) || input.entries.length === 0) {
    throw new BadRequestError('Add at least one course and its required groups.');
  }
  const entries = input.entries.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || Object.keys(entry).some((key) => !['offering', ...SLOT_TYPES.map((type) => `${type}Slot`)].includes(key))) {
      throw new BadRequestError('Each course entry must contain an offering and its slot IDs only.');
    }
    const result = { offering: objectId(entry.offering, 'course offering') };
    for (const type of SLOT_TYPES) {
      const key = `${type}Slot`;
      if (entry[key] !== undefined) result[key] = objectId(entry[key], `${type} group`);
    }
    return result;
  });
  if (new Set(entries.map((entry) => entry.offering)).size !== entries.length) {
    throw new BadRequestError('A course can appear only once in a template.');
  }
  req.validated = { ...scope, groupNumber: input.groupNumber, entries };
  next();
}
