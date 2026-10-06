import { PREFERENCE_KINDS, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';
import { SchedulingPreference } from '../models/SchedulingPreference.js';
import { BadRequestError } from '../utils/errors.js';

function id(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new BadRequestError('Choose a valid academic term or course.');
  return value.toLowerCase();
}

export function validatePreferenceQuery(req, res, next) {
  if (Object.keys(req.query).some((key) => key !== 'term')) throw new BadRequestError('Use only an academic term to view your preferences.');
  req.termId = req.query.term === undefined ? undefined : id(req.query.term);
  next();
}

export function validatePreferences(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['term', 'items', 'note', 'expectedVersion'].includes(key))) {
    throw new BadRequestError('Submit only your term, ranked preferences, note and saved version.');
  }
  const term = id(body.term);
  if (!(body.expectedVersion === null || (Number.isSafeInteger(body.expectedVersion) && body.expectedVersion >= 0))) {
    throw new BadRequestError('Reload saved preferences to obtain their version before saving.');
  }
  if (!Array.isArray(body.items)) throw new BadRequestError('Preferences must be an ordered list.');
  const items = body.items.map((item, index) => {
    const fail = (message) => { throw new BadRequestError(`Preference ${index + 1}: ${message}`); };
    if (!item || typeof item !== 'object' || Array.isArray(item) || !PREFERENCE_KINDS.includes(item.kind)) fail('choose a valid preference type.');
    const time = ['preferredTimeRange', 'avoidedTimeRange'].includes(item.kind);
    const group = item.kind === 'preferredGroup';
    const fields = group ? ['kind', 'course', 'groupNumber'] : time ? ['kind', 'day', 'startMinute', 'endMinute'] : ['kind', 'day'];
    if (Object.keys(item).some((key) => !fields.includes(key))) fail('include only fields that apply to this preference type.');
    const result = { kind: item.kind };
    if (!group && (!time || item.day !== undefined)) {
      if (!WEEK_DAYS.includes(item.day)) fail('choose a teaching day.');
      result.day = item.day;
    }
    if (time) {
      if (!Number.isInteger(item.startMinute) || !Number.isInteger(item.endMinute)
        || item.startMinute < 0 || item.endMinute > MINUTES_PER_DAY || item.endMinute <= item.startMinute) {
        fail('enter a valid time range with the end after the start.');
      }
      result.startMinute = item.startMinute; result.endMinute = item.endMinute;
    }
    if (group) {
      result.course = id(item.course);
      if (!Number.isSafeInteger(item.groupNumber) || item.groupNumber < 1) fail('choose a positive whole group number.');
      result.groupNumber = item.groupNumber;
    }
    return result;
  });
  if (new Set(items.map((item) => JSON.stringify(item))).size !== items.length) throw new BadRequestError('Each preference should appear only once. Use its position to set its priority.');
  const maxNoteLength = SchedulingPreference.schema.path('note').options.maxlength;
  if (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > maxNoteLength)) {
    throw new BadRequestError(`Your optional note must be text of at most ${maxNoteLength} characters.`);
  }
  req.validated = { term, items, note: (body.note ?? '').trim(), expectedVersion: body.expectedVersion };
  next();
}
