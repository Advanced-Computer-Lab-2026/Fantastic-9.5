import mongoose from 'mongoose';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { COURSE_TYPES, FACULTIES, MAJORS, MAX_SEMESTER, MIN_SEMESTER, TERM_SEASONS } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

const CANONICAL_HEADERS = {
  'code': 'code',
  'course code': 'code',
  'course_code': 'code',
  'coursecode': 'code',
  'name': 'name',
  'course name': 'name',
  'coursename': 'name',
  'course_name': 'name',
  'title': 'name',
  'credithours': 'creditHours',
  'credit hours': 'creditHours',
  'credit_hours': 'creditHours',
  'credits': 'creditHours',
  'type': 'type',
  'course type': 'type',
  'course_type': 'type',
  'coursetype': 'type',
  'faculty': 'faculty',
  'major': 'faculty',
  'faculty/major': 'faculty',
  'faculty / major': 'faculty',
  'faculty_major': 'faculty',
  'recommendedsemester': 'recommendedSemester',
  'recommended semester': 'recommendedSemester',
  'recommended_semester': 'recommendedSemester',
  'semester': 'recommendedSemester',
  'offeringseason': 'offeringSeason',
  'offering season': 'offeringSeason',
  'offering seasons': 'offeringSeason',
  'offering_season': 'offeringSeason',
  'offering_seasons': 'offeringSeason',
  'season': 'offeringSeason',
  'seasons': 'offeringSeason',
  'prerequisites': 'prerequisites',
  'prerequisite': 'prerequisites',
  'lecturehours': 'lectureHours',
  'lecture hours': 'lectureHours',
  'lecture_hours': 'lectureHours',
  'tutorialhours': 'tutorialHours',
  'tutorial hours': 'tutorialHours',
  'tutorial_hours': 'tutorialHours',
  'labhours': 'labHours',
  'lab hours': 'labHours',
  'lab_hours': 'labHours',
};

const REQUIRED_CSV_FIELDS = ['code', 'name', 'creditHours', 'type', 'faculty', 'recommendedSemester', 'offeringSeason', 'prerequisites'];

const FACULTY_MAJOR_MAP = {
  // Faculty of Media Engineering & Technology (covers CS & DMET)
  'MET': ['CS', 'DMET'],
  'MEDIA ENGINEERING AND TECHNOLOGY': ['CS', 'DMET'],
  'MEDIA ENGINEERING & TECHNOLOGY': ['CS', 'DMET'],
  'FACULTY OF MEDIA ENGINEERING AND TECHNOLOGY': ['CS', 'DMET'],
  'FACULTY OF MEDIA ENGINEERING & TECHNOLOGY': ['CS', 'DMET'],
  'GENERAL ELECTIVES': ['CS', 'DMET'],
  'GENERAL ELECTIVE': ['CS', 'DMET'],
  'GENERAL': ['CS', 'DMET'],
  'ELECTIVES': ['CS', 'DMET'],
  'ELECTIVE': ['CS', 'DMET'],
  'HUMA': ['CS', 'DMET'],
  'HUMANITIES': ['CS', 'DMET'],
  'ALL': ['CS', 'DMET'],

  // Computer Science
  'CS': ['CS'],
  'COMPUTER SCIENCE': ['CS'],
  'COMPUTER SCIENCE AND ENGINEERING': ['CS'],
  'COMPUTER SCIENCE & ENGINEERING': ['CS'],
  'CSEN': ['CS'],

  // Digital Media Engineering & Technology
  'DMET': ['DMET'],
  'DIGITAL MEDIA ENGINEERING AND TECHNOLOGY': ['DMET'],
  'DIGITAL MEDIA ENGINEERING & TECHNOLOGY': ['DMET'],
  'DIGITAL MEDIA': ['DMET'],
};

function resolveMajors(facultyInput) {
  if (!facultyInput) return [];
  const clean = String(facultyInput).trim().toUpperCase();
  if (FACULTY_MAJOR_MAP[clean]) {
    return FACULTY_MAJOR_MAP[clean];
  }
  const tokens = clean.split(/[,|;/]/).map((t) => t.trim()).filter(Boolean);
  const resolved = [];
  for (const token of tokens) {
    if (FACULTY_MAJOR_MAP[token]) {
      resolved.push(...FACULTY_MAJOR_MAP[token]);
    } else if (MAJORS.includes(token)) {
      resolved.push(token);
    }
  }
  if (resolved.length) {
    return [...new Set(resolved)];
  }
  return [clean];
}

function normalizeSeason(season) {
  const s = String(season || '').trim().toLowerCase();
  if (s === 'fall' || s === 'autumn' || s.includes('fall') || s.includes('autumn')) {
    return 'winter';
  }
  if (s.includes('winter')) return 'winter';
  if (s.includes('spring')) return 'spring';
  if (s.includes('summer')) return 'summer';
  return s;
}

function parsePrerequisitesList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
  }
  if (!raw) return [];
  const items = String(raw).split(/[,|;]/).map((item) => item.trim()).filter(Boolean);
  return items
    .filter((item) => {
      const lower = item.toLowerCase();
      return (
        lower !== '—' &&
        lower !== '-' &&
        lower !== '–' &&
        lower !== 'none' &&
        lower !== 'n/a' &&
        lower !== 'null' &&
        lower !== 'nil'
      );
    })
    .map((item) => item.toUpperCase());
}

function normaliseInput(input) {
  const semester = Number(input.recommendedSemester);
  const seasons = input.offeringSeasons || input.offeringSeason;
  let curriculum = input.curriculum;
  if (!curriculum) {
    const majors = resolveMajors(input.faculty || input.major);
    curriculum = majors.map((major) => ({ major, semester }));
  }
  const rawSeasonsList = Array.isArray(seasons)
    ? seasons
    : String(seasons || '').split(/[,|;]/).map((item) => item.trim()).filter(Boolean);
  const offeringSeasons = [...new Set(rawSeasonsList.map(normalizeSeason).filter(Boolean))];

  const rawPrereqs = Array.isArray(input.prerequisites)
    ? input.prerequisites
    : parsePrerequisitesList(input.prerequisites);
  return {
    code: String(input.code ?? '').trim().toUpperCase(),
    name: String(input.name ?? '').trim(),
    creditHours: Number(input.creditHours),
    type: String(input.type ?? '').trim().toLowerCase(),
    curriculum,
    offeringSeasons,
    prerequisites: rawPrereqs,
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
  if (payload.code && payload.prerequisites.some((p) => String(p).trim().toUpperCase() === payload.code)) {
    errors.push(`${prefix}A course cannot be its own prerequisite.`);
  }
  return { payload, errors };
}

async function resolvePrerequisites(prerequisites) {
  const values = parsePrerequisitesList(prerequisites);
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

// A prerequisite must sit in an earlier semester than the course it unlocks, in every major both appear in.
function prerequisiteOrderErrors(course, prerequisite, prefix = '') {
  const errors = [];
  for (const placement of course.curriculum || []) {
    const earlier = (prerequisite.curriculum || []).find((item) => item.major === placement.major);
    if (earlier && Number(earlier.semester) >= Number(placement.semester)) {
      errors.push(`${prefix}${prerequisite.code} (${placement.major} semester ${earlier.semester}) cannot be a prerequisite of ${course.code} (${placement.major} semester ${placement.semester}). A prerequisite must be in an earlier semester.`);
    }
  }
  return errors;
}

async function assertPrerequisiteOrder(course, prerequisiteIds, courseId) {
  const [prerequisites, dependents] = await Promise.all([
    Course.find({ _id: { $in: prerequisiteIds } }).select('code curriculum').lean(),
    courseId ? Course.find({ prerequisites: courseId }).select('code curriculum').lean() : [],
  ]);
  const errors = [
    ...prerequisites.flatMap((prerequisite) => prerequisiteOrderErrors(course, prerequisite)),
    ...dependents.flatMap((dependent) => prerequisiteOrderErrors(dependent, course)),
  ];
  if (errors.length) throw new BadRequestError('Course prerequisites are not valid.', errors);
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
  await assertPrerequisiteOrder(payload, payload.prerequisites);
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
  await assertPrerequisiteOrder(payload, payload.prerequisites, id);
  Object.assign(course, payload);
  return (await course.save()).populate('prerequisites', 'code name');
}

export async function deleteCourse(id) {
  const [offering, dependent, record] = await Promise.all([
    CourseOffering.exists({ course: id }),
    Course.exists({ prerequisites: id }),
    CourseRecord.exists({ course: id }),
  ]);
  if (offering) throw new ConflictError('This course has course offerings. Delete its offerings first.');
  if (dependent) throw new ConflictError('This course is a prerequisite of another course. Remove it from those courses first.');
  if (record) throw new ConflictError('Students have academic records for this course, so it cannot be deleted.');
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
  const rawHeaders = rows.shift();
  const headers = rawHeaders.map((header) => {
    const cleaned = header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, ' ');
    const stripped = cleaned.replace(/[\s_\-/]+/g, '');
    return CANONICAL_HEADERS[cleaned] || CANONICAL_HEADERS[stripped] || cleaned;
  });
  const missing = REQUIRED_CSV_FIELDS.filter((field) => !headers.includes(field));
  if (missing.length) throw new BadRequestError(`CSV is missing required columns: ${missing.join(', ')}.`);
  return rows.map((values) => Object.fromEntries(headers.map((header, column) => [header, values[column] ?? ''])));
}

export async function importCourses(buffer) {
  const rows = parseCsv(buffer.toString('utf8'));
  const errors = [];
  const rawPayloads = [];

  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2;
    const prereqList = parsePrerequisitesList(row.prerequisites);
    const { payload, errors: rowErrors } = validatePayload({
      ...row,
      prerequisites: prereqList,
    }, rowNumber);

    errors.push(...rowErrors);
    rawPayloads.push({ payload, rowNumber, rawPrereqs: prereqList });
  }

  const codes = rawPayloads.map((r) => r.payload.code).filter(Boolean);
  if (new Set(codes).size !== codes.length) {
    errors.push('CSV contains duplicate course codes.');
  }

  const referencedPrereqCodes = new Set();
  for (const { rawPrereqs } of rawPayloads) {
    for (const prereq of rawPrereqs) {
      referencedPrereqCodes.add(prereq);
    }
  }

  const allQueryCodes = [...new Set([...codes, ...referencedPrereqCodes])];
  const existingCourses = await Course.find({ code: { $in: allQueryCodes } })
    .select('_id code curriculum lectureHours tutorialHours labHours')
    .lean();

  const existingByCode = new Map(existingCourses.map((c) => [c.code, c]));
  const codeToIdMap = new Map();

  for (const course of existingCourses) {
    codeToIdMap.set(course.code, course._id);
  }

  for (const code of codes) {
    if (!codeToIdMap.has(code)) {
      codeToIdMap.set(code, new mongoose.Types.ObjectId());
    }
  }

  for (const { payload, rowNumber, rawPrereqs } of rawPayloads) {
    const resolvedIds = [];
    for (const prereqCode of rawPrereqs) {
      if (prereqCode === payload.code) {
        errors.push(`Row ${rowNumber}: A course cannot be its own prerequisite.`);
        continue;
      }
      const targetId = codeToIdMap.get(prereqCode);
      if (!targetId) {
        errors.push(`Row ${rowNumber}: Prerequisite course "${prereqCode}" was not found.`);
      } else {
        resolvedIds.push(targetId);
      }
    }
    payload.prerequisites = [...new Set(resolvedIds.map(String))];
  }

  const curriculumByCode = new Map(existingCourses.map((c) => [c.code, c.curriculum || []]));
  for (const { payload } of rawPayloads) {
    const kept = (curriculumByCode.get(payload.code) || []).filter((c) => !payload.curriculum.some((n) => n.major === c.major));
    curriculumByCode.set(payload.code, [...kept, ...payload.curriculum]);
  }
  for (const { payload, rowNumber, rawPrereqs } of rawPayloads) {
    for (const prereqCode of rawPrereqs) {
      if (prereqCode === payload.code || !curriculumByCode.has(prereqCode)) continue;
      errors.push(...prerequisiteOrderErrors(
        { code: payload.code, curriculum: curriculumByCode.get(payload.code) },
        { code: prereqCode, curriculum: curriculumByCode.get(prereqCode) },
        `Row ${rowNumber}: `,
      ));
    }
  }

  const adjacency = new Map();
  for (const { payload, rawPrereqs } of rawPayloads) {
    adjacency.set(payload.code, rawPrereqs);
  }
  function hasCycle(startCode) {
    const visited = new Set();
    const stack = [startCode];
    while (stack.length > 0) {
      const curr = stack.pop();
      const prereqs = adjacency.get(curr) || [];
      for (const p of prereqs) {
        if (p === startCode) return true;
        if (!visited.has(p) && adjacency.has(p)) {
          visited.add(p);
          stack.push(p);
        }
      }
    }
    return false;
  }
  for (const { payload, rowNumber } of rawPayloads) {
    if (payload.code && hasCycle(payload.code)) {
      errors.push(`Row ${rowNumber}: Circular prerequisite dependency detected for course "${payload.code}".`);
    }
  }

  if (errors.length) {
    throw new BadRequestError('CSV validation failed. No courses were imported.', errors);
  }

  const operations = rawPayloads.map(({ payload }) => {
    const assignedId = codeToIdMap.get(payload.code);
    const existing = existingByCode.get(payload.code);

    let curriculum = payload.curriculum;
    let lectureHours = payload.lectureHours;
    let tutorialHours = payload.tutorialHours;
    let labHours = payload.labHours;

    if (existing) {
      if (
        lectureHours === 0 &&
        tutorialHours === 0 &&
        labHours === 0 &&
        (existing.lectureHours > 0 || existing.tutorialHours > 0 || existing.labHours > 0)
      ) {
        lectureHours = existing.lectureHours;
        tutorialHours = existing.tutorialHours;
        labHours = existing.labHours;
      }

      const updatedMajors = new Set(payload.curriculum.map((c) => c.major));
      const preservedCurriculum = (existing.curriculum || []).filter((c) => !updatedMajors.has(c.major));
      curriculum = [...preservedCurriculum, ...payload.curriculum];
    }

    const docToSet = {
      name: payload.name,
      creditHours: payload.creditHours,
      type: payload.type,
      curriculum,
      offeringSeasons: payload.offeringSeasons,
      prerequisites: payload.prerequisites,
      lectureHours,
      tutorialHours,
      labHours,
    };

    return {
      updateOne: {
        filter: { code: payload.code },
        update: {
          $set: docToSet,
          $setOnInsert: { _id: assignedId, code: payload.code },
        },
        upsert: true,
      },
    };
  });

  const runInTransaction = async (work) => {
    if (typeof mongoose.connection?.transaction === 'function') {
      return mongoose.connection.transaction(work);
    }
    const session = await mongoose.startSession();
    try {
      let res;
      await session.withTransaction(async () => {
        res = await work(session);
      });
      return res;
    } finally {
      await session.endSession();
    }
  };

  const result = await runInTransaction(async (session) => {
    return Course.bulkWrite(operations, { session });
  });

  const upsertedCount = result?.upsertedCount ?? 0;
  const matchedCount = result?.matchedCount ?? 0;
  const modifiedCount = result?.modifiedCount ?? 0;

  return {
    imported: rawPayloads.length,
    created: upsertedCount,
    updated: matchedCount,
    modified: modifiedCount,
    rows: rawPayloads.length,
  };
}
