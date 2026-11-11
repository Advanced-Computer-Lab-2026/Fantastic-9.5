import mongoose from 'mongoose';
import { MAJORS, MAX_SEMESTER, MIN_SEMESTER, MINUTES_PER_DAY, SLOT_TYPES, WEEK_DAYS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';

const isInt = (value) => Number.isInteger(value);
const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);

function sessionErrors(sessions, label) {
  if (!Array.isArray(sessions) || sessions.length === 0) return [`${label}: add at least one weekly session.`];
  return sessions.flatMap((session, index) => {
    const name = `${label}, session ${index + 1}`;
    if (!session || typeof session !== 'object') return [`${name}: is not valid.`];
    const errors = [];
    if (!WEEK_DAYS.includes(session.day)) errors.push(`${name}: day must be one of ${WEEK_DAYS.join(', ')}.`);
    if (!isInt(session.startMinute) || session.startMinute < 0 || session.startMinute >= MINUTES_PER_DAY) errors.push(`${name}: start time is not valid.`);
    if (!isInt(session.endMinute) || session.endMinute <= (session.startMinute ?? 0) || session.endMinute > MINUTES_PER_DAY) errors.push(`${name}: end time must be after the start time.`);
    if (typeof session.room !== 'string' || !session.room.trim()) errors.push(`${name}: room is required.`);
    return errors;
  });
}

function normaliseSessions(sessions) {
  return sessions.map(({ day, startMinute, endMinute, room }) => ({ day, startMinute, endMinute, room: room.trim() }));
}

function slotErrors(slot, index) {
  const label = `Slot ${index + 1}`;
  if (!slot || typeof slot !== 'object') return [`${label}: is not valid.`];
  const errors = [];
  if (!SLOT_TYPES.includes(slot.type)) errors.push(`${label}: type must be lecture, tutorial or lab.`);
  if (!isInt(slot.groupNumber) || slot.groupNumber < 1) errors.push(`${label}: group number must be a whole number of 1 or more.`);
  if (!isInt(slot.capacity) || slot.capacity < 1) errors.push(`${label}: maximum capacity must be a whole number of 1 or more.`);
  return [...errors, ...sessionErrors(slot.sessions, label)];
}

function instructorErrors(instructors) {
  if (!Array.isArray(instructors) || instructors.some((name) => typeof name !== 'string')) return ['Instructors must be a list of names.'];
  return [];
}

function groupErrors(groups) {
  if (!Array.isArray(groups)) return ['Eligible groups must be a list of major and semester pairs.'];
  const bad = groups.some((group) => !group || !MAJORS.includes(group.major)
    || !isInt(group.semester) || group.semester < MIN_SEMESTER || group.semester > MAX_SEMESTER);
  return bad ? [`Each eligible group needs a major (${MAJORS.join(' or ')}) and a semester from ${MIN_SEMESTER} to ${MAX_SEMESTER}.`] : [];
}

const cleanInstructors = (list) => [...new Set(list.map((name) => name.trim()).filter(Boolean))];
const cleanGroups = (groups) => groups.map(({ major, semester }) => ({ major, semester }));

function reject(errors) {
  if (errors.length) throw new BadRequestError('The offering details are not valid.', errors);
}

// Only whitelisted, typed fields reach the service. Seat counts are never accepted from clients.
export function validateOfferingCreate(req, res, next) {
  const body = req.body ?? {};
  const errors = [];
  if (!isId(body.courseId)) errors.push('Choose a catalogue course.');
  if (!isId(body.termId)) errors.push('Choose an academic term.');
  if (body.instructors !== undefined) errors.push(...instructorErrors(body.instructors));
  if (body.eligibleGroups !== undefined) errors.push(...groupErrors(body.eligibleGroups));
  if (body.isPublished !== undefined && typeof body.isPublished !== 'boolean') errors.push('Publication status must be true or false.');
  if (!Array.isArray(body.slots) || body.slots.length === 0) errors.push('Add at least one lecture, tutorial or lab group.');
  else errors.push(...body.slots.flatMap(slotErrors));
  reject(errors);

  req.body = {
    courseId: body.courseId,
    termId: body.termId,
    instructors: cleanInstructors(body.instructors ?? []),
    eligibleGroups: body.eligibleGroups ? cleanGroups(body.eligibleGroups) : [],
    isPublished: body.isPublished ?? false,
    slots: body.slots.map(({ type, groupNumber, capacity, sessions }) => ({
      type, groupNumber, capacity, sessions: normaliseSessions(sessions),
    })),
  };
  next();
}

export function validateOfferingUpdate(req, res, next) {
  const body = req.body ?? {};
  const errors = [];
  if (body.instructors === undefined && body.eligibleGroups === undefined) errors.push('Send instructors or eligible groups to update.');
  if (body.instructors !== undefined) errors.push(...instructorErrors(body.instructors));
  if (body.eligibleGroups !== undefined) {
    errors.push(...groupErrors(body.eligibleGroups));
    if (Array.isArray(body.eligibleGroups) && body.eligibleGroups.length === 0) errors.push('Keep at least one eligible major and semester.');
  }
  reject(errors);

  req.body = {
    ...(body.instructors !== undefined && { instructors: cleanInstructors(body.instructors) }),
    ...(body.eligibleGroups !== undefined && { eligibleGroups: cleanGroups(body.eligibleGroups) }),
  };
  next();
}

export function validatePublication(req, res, next) {
  if (typeof req.body?.isPublished !== 'boolean') throw new BadRequestError('Send isPublished as true or false.');
  req.body = { isPublished: req.body.isPublished };
  next();
}

export function validateNewSlot(req, res, next) {
  const errors = slotErrors(req.body, 0);
  reject(errors);
  const { type, groupNumber, capacity, sessions } = req.body;
  req.body = { type, groupNumber, capacity, sessions: normaliseSessions(sessions) };
  next();
}

// A slot's type and group number are fixed once created; only seats and meetings change.
export function validateSlotUpdate(req, res, next) {
  const body = req.body ?? {};
  const errors = [];
  if (!isInt(body.capacity) || body.capacity < 1) errors.push('Maximum capacity must be a whole number of 1 or more.');
  errors.push(...sessionErrors(body.sessions, 'Slot'));
  reject(errors);
  req.body = { capacity: body.capacity, sessions: normaliseSessions(body.sessions) };
  next();
}

export function validateOfferingQuery(req, res, next) {
  const { termId, publication, search } = req.query;
  if (termId !== undefined && !isId(termId)) throw new BadRequestError('The selected term is not valid.');
  if (publication !== undefined && !['published', 'unpublished', 'all'].includes(publication)) {
    throw new BadRequestError('Publication must be published, unpublished or all.');
  }
  if (search !== undefined && (typeof search !== 'string' || search.length > 80)) throw new BadRequestError('The search text is not valid.');
  req.filters = { termId, publication: publication ?? 'all', search: (search ?? '').trim() };
  next();
}

export function validateOfferingParams(req, res, next) {
  for (const key of ['offeringId', 'slotId', 'courseId']) {
    if (req.params[key] !== undefined && !isId(req.params[key])) throw new BadRequestError('That offering or group could not be found.');
  }
  next();
}

export function validateDuplication(req, res, next) {
  const { sourceTermId, targetTermId } = req.body ?? {};
  const errors = [];
  if (!isId(sourceTermId)) errors.push('Choose the term to copy offerings from.');
  if (!isId(targetTermId)) errors.push('Choose the term to copy offerings into.');
  reject(errors);
  req.body = { sourceTermId, targetTermId };
  next();
}
