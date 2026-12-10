import mongoose from 'mongoose';
import {
  OFFICE_HOUR_BLOCK_REASONS, OFFICE_HOUR_LOCATION_MAX_LENGTH, OFFICE_HOUR_SLOT_LENGTHS, OFFICE_HOUR_TOPIC_MAX_LENGTH,
} from '../constants/officeHours.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { minutesOf } from '../services/officeHoursSlots.js';
import { BadRequestError } from '../utils/errors.js';

// Request checks for office hours (#98). Business rules (overlap, past dates, booked slots) live in the services.

function objectId(value, message) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new BadRequestError(message);
  return value.toLowerCase();
}

function plainBody(body, keys, message) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !keys.includes(key))) {
    throw new BadRequestError(message);
  }
  return body;
}

const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(startOfCampusDay(value).getTime());

// :id of a block or a slot.
export function validateId(req, res, next) {
  req.params.id = objectId(req.params.id, 'Choose office hours from the list.');
  next();
}

// Body: { date, startTime, endTime, slotLengthMinutes, location }.
export function validatePublish(req, res, next) {
  const body = plainBody(req.body, ['date', 'startTime', 'endTime', 'slotLengthMinutes', 'location'],
    'Send the day, the start and end times, the slot length and the location.');
  if (!isDay(body.date)) throw new BadRequestError('Choose the day of your office hours.');
  const from = minutesOf(body.startTime);
  const to = minutesOf(body.endTime);
  if (Number.isNaN(from) || Number.isNaN(to)) throw new BadRequestError('Enter the start and end times as HH:MM.');
  if (from >= to) throw new BadRequestError('The start time must be before the end time.');
  if (!OFFICE_HOUR_SLOT_LENGTHS.includes(body.slotLengthMinutes)) {
    throw new BadRequestError(`Choose a slot length of ${OFFICE_HOUR_SLOT_LENGTHS.join(', ')} minutes.`);
  }
  if (to - from < body.slotLengthMinutes) throw new BadRequestError('The office hours are shorter than one slot.');
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  if (location.length < 2 || location.length > OFFICE_HOUR_LOCATION_MAX_LENGTH) {
    throw new BadRequestError(`Give a room or a meeting link (2–${OFFICE_HOUR_LOCATION_MAX_LENGTH} characters).`);
  }
  req.validated = { date: body.date, startTime: body.startTime, endTime: body.endTime,
    slotLengthMinutes: body.slotLengthMinutes, location };
  next();
}

// Body: { status: 'blocked', reason, toSlot? } or { status: 'free', toSlot? }. `toSlot` extends the change
// to every slot of the same block between :id and it.
export function validateSlotBlock(req, res, next) {
  const body = plainBody(req.body, ['status', 'reason', 'toSlot'], 'Send the new status, a reason and optionally the last slot.');
  if (!['blocked', 'free'].includes(body.status)) throw new BadRequestError('Mark the slot as blocked or free.');
  if (body.status === 'blocked' && !OFFICE_HOUR_BLOCK_REASONS.includes(body.reason)) {
    throw new BadRequestError('Say why the slot is blocked: tutorial, locked or other.');
  }
  if (body.status === 'free' && body.reason != null) throw new BadRequestError('A free slot has no reason.');
  req.validated = {
    status: body.status,
    reason: body.status === 'blocked' ? body.reason : null,
    toSlot: body.toSlot == null ? null : objectId(body.toSlot, 'Choose the last slot of the range.'),
  };
  next();
}

export function rejectQuery(req, res, next) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
  next();
}

// Query: ?advisor=<id>&date=YYYY-MM-DD — one advisor's slots on one campus day.
export function validateSlotQuery(req, res, next) {
  const keys = Object.keys(req.query);
  if (keys.some((key) => !['advisor', 'date'].includes(key))) throw new BadRequestError('Send only the advisor and the day.');
  if (!isDay(req.query.date)) throw new BadRequestError('Choose a day.');
  req.validated = { advisor: objectId(req.query.advisor, 'Choose an advisor.'), date: req.query.date };
  next();
}

// Body: { topic } — what the student wants to discuss, shown to the advisor.
export function validateBooking(req, res, next) {
  const body = plainBody(req.body, ['topic'], 'Send only the topic of the meeting.');
  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  if (topic.length < 3 || topic.length > OFFICE_HOUR_TOPIC_MAX_LENGTH) {
    throw new BadRequestError(`Say what you want to discuss (3–${OFFICE_HOUR_TOPIC_MAX_LENGTH} characters).`);
  }
  req.validated = { topic };
  next();
}
