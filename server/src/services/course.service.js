import mongoose from 'mongoose';
import { Course } from '../models/Course.js';
import { COURSE_TYPES, FACULTIES, MAJORS, MAX_SEMESTER, MIN_SEMESTER, TERM_SEASONS } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

const REQUIRED_CSV_FIELDS = ['code', 'name', 'creditHours', 'type', 'faculty', 'recommendedSemester', 'offeringSeason', 'prerequisites'];

function normaliseInput(input) {
  const faculty = input.faculty || input.major;
  const semester = Number(input.recommendedSemester);
  const seasons = input.offeringSeasons || input.offeringSeason;
  const curriculum = input.curriculum || [{ major: faculty, semester }];
  const offeringSeasons = Array.isArray(seasons) ? seasons : String(seasons || '').split(/[|;]/).map((item) => item.trim()).filter(Boolean);
  return {
    code: String(input.code ?? '').trim().toUpperCase(),
    name: String(input.name ?? '').trim(),
    creditHours: Number(input.creditHours),
    type: input.type,
    curriculum,
    offeringSeasons,
    prerequisites: input.prerequisites ?? [],
    lectureHours: input.lectureHours === undefined ? 0 : Number(input.lectureHours),
    tutorialHours: input.tutorialHours === undefined ? 0 : Number(input.tutorialHours),
    labHours: input.labHours === undefined ? 0 : Number(input.labHours),
  };
}

function validatePayload(input, rowNumber) {
  const payload = normaliseInput(input);
  const errors = [];
  const prefix = rowNumber ? `Row ${rowNumber}: ` : '';
  if (!payload.code) errors.push(`${prefix}Course code is required.`);
  if (!payload.name) errors.push(`${prefix}Course name is required.`);
  if (!Number.isInteger(payload.creditHours) || payload.creditHours < 1 || payload.creditHours > 8) errors.push(`${prefix}Credit hours must be a whole number from 1 to 8.`);
  if (!COURSE_TYPES.includes(payload.type)) errors.push(`${prefix}Course type must be core, elective or huma.`);
  if (!payload.curriculum.length || payload.curriculum.some((item) => !MAJORS.includes(item.major) || !Number.isInteger(Number(item.semester)) || Number(item.semester) < MIN_SEMESTER || Number(item.semester) > MAX_SEMESTER)) {
    errors.push(`${prefix}Faculty/major and recommended semester are invalid.`);
  }
  if (!payload.offeringSeasons.length || payload.offeringSeasons.some((season) => !TERM_SEASONS.includes(season))) {
    errors.push(`${prefix}Offering season must be winter, spring or summer.`);
  }
  if ([payload.lectureHours, payload.tutorialHours, payload.labHours].some((hours) => !Number.isInteger(hours) || hours < 0)) {
    errors.push(`${prefix}Contact hours must be non-negative whole numbers.`);
  }
  if (payload.lectureHours + payload.tutorialHours + payload.labHours > 0
      && payload.lectureHours + payload.tutorialHours + payload.labHours !== payload.creditHours) {
    errors.push(`${prefix}Credit hours must equal lecture, tutorial and lab hours.`);
  }
  return { payload, errors };
}

async function resolvePrerequisites(prerequisites) {
  const values = Array.isArray(prerequisites) ? prerequisites : String(prerequisites || '').split(/[|;]/).map((item) => item.trim()).filter(Boolean);
  const ids = [];
  for (const value of values) {
    if (mongoose.isValidObjectId(value)) ids.push(value);
    else {
      const course = await Course.findOne({ code: String(value).trim().toUpperCase() }).select('_id');
      if (!course) throw new BadRequestError(`Prerequisite course "${value}" was not found.`);
      ids.push(course._id);
    }
  }
  return [...new Set(ids.map(String))];
}

function present(course) {
  return course;
}

export async function listCourses({ search = '', type, faculty, season, page = 1, limit = 20 }) {
  const query = {};
  if (search.trim()) query.$or = [{ code: new RegExp(search.trim(), 'i') }, { name: new RegExp(search.trim(), 'i') }];
  if (type) query.type = type;
  if (faculty) query['curriculum.major'] = faculty;
  if (season) query.offeringSeasons = season;
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const [items, total] = await Promise.all([
    Course.find(query).populate('prerequisites', 'code name').sort({ code: 1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
    Course.countDocuments(query),
  ]);
  return { items: items.map(present), page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) };
}

export async function getCourse(id) {
  const course = await Course.findById(id).populate('prerequisites', 'code name').lean();
  if (!course) throw new NotFoundError('The course was not found.');
  return present(course);
}

export async function createCourse(input) {
  const { payload, errors } = validatePayload(input);
  if (errors.length) throw new BadRequestError('Course details are not valid.', errors);
  payload.prerequisites = await resolvePrerequisites(payload.prerequisites);
  if (await Course.exists({ code: payload.code })) throw new ConflictError('A course with this code already exists.');
  return (await Course.create(payload)).populate('prerequisites', 'code name');
}

export async function updateCourse(id, input) {
  const course = await Course.findById(id);
  if (!course) throw new NotFoundError('The course was not found.');
  const { payload, errors } = validatePayload({ ...course.toObject(), ...input });
  if (errors.length) throw new BadRequestError('Course details are not valid.', errors);
  if (payload.code !== course.code && await Course.exists({ code: payload.code, _id: { $ne: id } })) {
    throw new ConflictError('A course with this code already exists.');
  }
  payload.prerequisites = await resolvePrerequisites(payload.prerequisites);
  if (payload.prerequisites.some((idValue) => String(idValue) === String(id))) throw new BadRequestError('A course cannot be its own prerequisite.');
  Object.assign(course, payload);
  return (await course.save()).populate('prerequisites', 'code name');
}

export async function deleteCourse(id) {
  const deleted = await Course.findByIdAndDelete(id);
  if (!deleted) throw new NotFoundError('The course was not found.');
  return { id };
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index], next = text[index + 1];
    if (char === '"' && quoted && next === '"') { cell += '"'; index += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === ',' && !quoted) { row.push(cell.trim()); cell = ''; continue; }
    if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
      continue;
    }
    cell += char;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  if (!rows.length) throw new BadRequestError('The CSV file is empty.');
  const headers = rows.shift().map((header) => header.replace(/^\uFEFF/, '').trim());
  const missing = REQUIRED_CSV_FIELDS.filter((field) => !headers.includes(field));
  if (missing.length) throw new BadRequestError(`CSV is missing required columns: ${missing.join(', ')}.`);
  return rows.map((values) => Object.fromEntries(headers.map((header, column) => [header, values[column] ?? ''])));
}

export async function importCourses(buffer) {
  const rows = parseCsv(buffer.toString('utf8'));
  const prepared = [];
  const errors = [];
  for (const [index, row] of rows.entries()) {
    const { payload, errors: rowErrors } = validatePayload({
      ...row,
      prerequisites: row.prerequisites ? row.prerequisites.split(/[|;]/).map((item) => item.trim()).filter(Boolean) : [],
    }, index + 2);
    if (!rowErrors.length) {
      try { payload.prerequisites = await resolvePrerequisites(payload.prerequisites); }
      catch (error) { rowErrors.push(`Row ${index + 2}: ${error.message}`); }
    }
    errors.push(...rowErrors);
    prepared.push(payload);
  }
  const codes = prepared.map((row) => row.code);
  if (new Set(codes).size !== codes.length) errors.push('CSV contains duplicate course codes.');
  if (errors.length) throw new BadRequestError('CSV validation failed. No courses were imported.', errors);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await Course.bulkWrite(prepared.map((course) => ({
        updateOne: { filter: { code: course.code }, update: { $set: course }, upsert: true },
      })), { session });
    });
    return { imported: result.upsertedCount + result.modifiedCount, rows: prepared.length };
  } finally { await session.endSession(); }
}
