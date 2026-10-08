import { AcademicTerm } from '../models/AcademicTerm.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

const TERM_FIELDS = [
  'academicYear',
  'season',
  'termStartDate',
  'termEndDate',
  'teachingStartDate',
  'teachingEndDate',
  'advisingDeadline',
  'swapDeadline',
];

function termPayload(input) {
  return Object.fromEntries(TERM_FIELDS.filter((field) => input[field] !== undefined)
    .map((field) => [field, input[field]]));
}

export async function listTerms() {
  return AcademicTerm.find().sort({ termStartDate: -1 }).lean();
}

export async function createTerm(input) {
  const payload = termPayload(input);
  const existing = await AcademicTerm.exists({ academicYear: payload.academicYear, season: payload.season });
  if (existing) throw new ConflictError('A term for this academic year and season already exists.');
  return AcademicTerm.create(payload);
}

export async function updateTerm(id, input) {
  const term = await AcademicTerm.findById(id);
  if (!term) throw new NotFoundError('The academic term was not found.');
  Object.assign(term, termPayload(input));
  return term.save();
}
