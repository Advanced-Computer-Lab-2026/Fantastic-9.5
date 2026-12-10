// The two AI tasks of Schedule Copilot. The LLM never decides anything on its own:
// - interpretPreferenceText turns a student's own words into preference items that a person reviews;
// - explainOptions writes plain-language trade-offs for options the engine already built and validated.
// Every reply is validated here; anything invalid is dropped (items) or rejected as a whole (explanations).
// Only course codes, credit hours, days and times are sent, plus the student's own text after redactText.
import { createHash } from 'node:crypto';
import {
  COPILOT_MAX_INTERPRETED_ITEMS, COPILOT_OPTION_IDS, COPILOT_TIME_WINDOW, PREFERENCE_KINDS, WEEK_DAYS,
} from '../constants/academicRules.js';
import { AppError } from '../utils/errors.js';
import { completeJson, UNAVAILABLE_MESSAGE } from './llm.service.js';

const DAY_LABELS = {
  saturday: 'Saturday', sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday',
};
const TIME_KINDS = ['preferredTimeRange', 'avoidedTimeRange'];
const DAY_KINDS = ['preferredDay', 'avoidedDay', 'dayOff'];
const TAG_LABELS = { bestMatch: 'Best match', mostHours: 'Most credit hours', mostCompact: 'Most compact' };
const COURSE_CODE_PATTERN = /\b[A-Z]{2,5}\s?\d{3,4}\b/g;

export function minuteLabel(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Same sentences as describePreference in client/src/utils/preferenceFormat.js.
export function describeConstraint(item) {
  const day = DAY_LABELS[item.day] ?? '';
  const range = `${minuteLabel(item.startMinute ?? 0)} – ${minuteLabel(item.endMinute ?? 0)}`;
  switch (item.kind) {
    case 'preferredDay': return `Preferred day: ${day}`;
    case 'avoidedDay': return `Avoided day: ${day}`;
    case 'dayOff': return `Desired day off: ${day}`;
    case 'preferredTimeRange': return `Preferred time: ${day || 'Every day'} ${range}`;
    case 'avoidedTimeRange': return `Avoided time: ${day || 'Every day'} ${range}`;
    case 'preferredGroup': return `Preferred group: ${item.courseCode ?? item.course?.code ?? 'Course'}, group ${item.groupNumber}`;
    default: return item.kind;
  }
}

// Removes details that identify a person before text leaves the server.
export function redactText(text) {
  return String(text ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[removed]')
    // Student IDs look like 61-305 or 49-1234; short ranges such as "3-5" or "10-12" are times and stay.
    .replace(/\b\d{2}-\d{3,5}\b/g, '[removed]')
    .replace(/\+?\d[\d\s-]{6,}\d/g, '[removed]');
}

function parseTime(value) {
  if (typeof value !== 'string' || !/^\d{1,2}:\d{2}$/.test(value.trim())) return null;
  const [hours, minutes] = value.trim().split(':').map(Number);
  if (hours > 24 || minutes > 59) return null;
  return hours * 60 + minutes;
}

const normalCode = (code) => String(code ?? '').replace(/\s+/g, '').toUpperCase();

const INTERPRET_SYSTEM = `You convert a university student's scheduling wishes into structured preferences.
Return only JSON: {"items":[{"kind":"...","day":"...","start":"HH:MM","end":"HH:MM","courseCode":"...","groupNumber":1,"quote":"..."}],"unmatched":["..."]}
Allowed kinds: preferredDay, avoidedDay, dayOff, preferredTimeRange, avoidedTimeRange, preferredGroup.
Days: saturday, sunday, monday, tuesday, wednesday, thursday (the teaching week; there are no Friday classes).
Use day for every kind except preferredGroup. Time kinds need start and end in 24-hour HH:MM; day is optional for them (omit it for "every day").
"Mornings" means 08:00-12:00, "afternoons" 12:00-17:00, "finish by X" means avoid X-21:00, "start after X" means avoid 08:00-X.
One item per wish: when a time wish applies to every day or "most days", give one item without day; never repeat it for each day.
Keep the student's scope: "Tuesday mornings" is a time range on Tuesday, not the whole day; only use dayOff or avoidedDay when they mean the whole day.
preferredGroup needs courseCode and groupNumber from the provided course list only.
quote must be the exact words from the student's text that the item came from.
Put any wish you cannot express with these kinds in unmatched, in a few words. Never invent courses, groups or days. At most 10 items, highest priority first.`;

const interpretCache = new Map();
const CACHE_LIMIT = 100;

// Validates one model item against the allowed courses; returns a stored-preference item or a reason it was dropped.
function checkItem(raw, coursesByCode, originalText) {
  if (!raw || typeof raw !== 'object' || !PREFERENCE_KINDS.includes(raw.kind)) return { dropped: 'an unsupported kind of wish' };
  const quote = typeof raw.quote === 'string' && raw.quote.trim()
    && originalText.toLowerCase().includes(raw.quote.trim().toLowerCase()) ? raw.quote.trim().slice(0, 200) : undefined;
  const label = quote ? `"${quote}"` : raw.kind;
  const item = { kind: raw.kind };
  const day = typeof raw.day === 'string' ? raw.day.trim().toLowerCase() : '';
  if (DAY_KINDS.includes(raw.kind)) {
    if (!WEEK_DAYS.includes(day)) return { dropped: label };
    item.day = day;
  }
  if (TIME_KINDS.includes(raw.kind)) {
    if (day) {
      if (!WEEK_DAYS.includes(day)) return { dropped: label };
      item.day = day;
    }
    const start = parseTime(raw.start);
    const end = parseTime(raw.end);
    if (start === null || end === null || start < COPILOT_TIME_WINDOW.start || end > COPILOT_TIME_WINDOW.end || end <= start) {
      return { dropped: label };
    }
    item.startMinute = start;
    item.endMinute = end;
  }
  if (raw.kind === 'preferredGroup') {
    const course = coursesByCode.get(normalCode(raw.courseCode));
    const groupNumber = Number(raw.groupNumber);
    if (!course || !Number.isSafeInteger(groupNumber) || !course.groups.includes(groupNumber)) return { dropped: label };
    item.course = String(course.id);
    item.courseCode = course.code;
    item.groupNumber = groupNumber;
  }
  if (quote) item.quote = quote;
  return { item };
}

// A time wish the model repeated for three or more days with the same quote becomes one every-day item.
export function mergeDaySplits(items) {
  const groups = new Map();
  for (const item of items) {
    if (!TIME_KINDS.includes(item.kind) || !item.day || !item.quote) continue;
    const key = JSON.stringify([item.kind, item.startMinute, item.endMinute, item.quote]);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const merged = new Set([...groups.values()].filter((group) => group.length >= 3).flat());
  const result = [];
  for (const item of items) {
    if (!merged.has(item)) { result.push(item); continue; }
    const key = JSON.stringify([item.kind, item.startMinute, item.endMinute, item.quote]);
    if (groups.get(key)[0] !== item) continue;
    const { day: _day, ...everyDay } = item;
    result.push(everyDay);
  }
  return result;
}

const itemKey = ({ kind, day, startMinute, endMinute, course, groupNumber }) =>
  JSON.stringify([kind, day ?? null, startMinute ?? null, endMinute ?? null, course ?? null, groupNumber ?? null]);

// text: the student's words. courses: [{ id, code, name, groups: [numbers] }] the student can be placed in.
// Returns { items, unmatched, provider, model }. Items use the stored preference shape plus courseCode and quote.
export async function interpretPreferenceText({ text, courses }) {
  const original = String(text ?? '').trim();
  const safeText = redactText(original);
  const allowed = courses.map(({ code, name, groups }) => ({ code, name, groups }));
  const cacheKey = createHash('sha256').update(JSON.stringify([safeText, allowed])).digest('hex');
  if (interpretCache.has(cacheKey)) return interpretCache.get(cacheKey);

  const reply = await completeJson({ system: INTERPRET_SYSTEM, user: JSON.stringify({ text: safeText, courses: allowed }), temperature: 0 });
  const coursesByCode = new Map(courses.map((course) => [normalCode(course.code), course]));
  const items = [];
  const seen = new Set();
  const unmatched = (Array.isArray(reply.data.unmatched) ? reply.data.unmatched : [])
    .filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim().slice(0, 120)).slice(0, 5);
  for (const raw of Array.isArray(reply.data.items) ? reply.data.items : []) {
    const { item, dropped } = checkItem(raw, coursesByCode, original);
    if (dropped) { unmatched.push(`Could not use ${dropped}`); continue; }
    const key = itemKey(item);
    if (seen.has(key) || items.length >= COPILOT_MAX_INTERPRETED_ITEMS) continue;
    seen.add(key);
    items.push(item);
  }
  const result = { items: mergeDaySplits(items), unmatched, provider: reply.provider, model: reply.model };
  if (interpretCache.size >= CACHE_LIMIT) interpretCache.delete(interpretCache.keys().next().value);
  interpretCache.set(cacheKey, result);
  return result;
}

export function clearInterpretCache() {
  interpretCache.clear();
}

const EXPLAIN_SYSTEM = `You help a university academic advisor choose between schedule options for one student. Every option is already valid.
Explain what actually differs between the options, in plain, neutral English. Use only facts from the input; never guess.
"preferences" are the student's wishes, most important first (rank 1 matters most). Each option lists exactly which it meets and misses.
"freeDays" lists the only days without classes in that option; never call any other day free or off.
"differsFromOtherOptions" lists what only that option has; use it to tell similar options apart.
Do not repeat facts that are the same for every option except in the overview. Do not recommend breaking rules.
Return only JSON: {"overview":"max 2 sentences: what all options share and the main choice between them","options":[{"optionId":"A","summary":"max 2 sentences on what makes this option different","tradeOffs":["max 3 short points"]}]}`;

function groupsLabel(groups) {
  const short = { lecture: 'L', tutorial: 'T', lab: 'Lab' };
  return groups.map((group) => `${short[group.type]}${group.groupNumber}`).join(' ');
}

const GROUP_NAMES = { lecture: 'lecture', tutorial: 'tutorial', lab: 'lab' };

// What only this option has, computed in code so the explanation can tell similar options apart:
// courses no other option takes, and groups that differ from every other option's group of the same course.
export function differences(option, options) {
  const others = options.filter((other) => other.optionId !== option.optionId);
  const points = [];
  for (const course of option.courses) {
    const otherCourses = others.map((other) => other.courses.find((item) => item.code === course.code)).filter(Boolean);
    if (!otherCourses.length) { points.push(`Only option with ${course.code}`); continue; }
    for (const group of course.groups) {
      const otherNumbers = otherCourses.map((item) => item.groups.find((candidate) => candidate.type === group.type)?.groupNumber);
      if (otherNumbers.every((number) => number !== group.groupNumber)) {
        const sessions = group.sessions.map((session) => `${DAY_LABELS[session.day]} ${minuteLabel(session.startMinute)}`).join(', ');
        points.push(`${course.code} ${GROUP_NAMES[group.type]} group ${group.groupNumber}${sessions ? ` (${sessions})` : ''}`
          + ` instead of group ${[...new Set(otherNumbers)].join(' or ')}`);
      }
    }
  }
  return points.length ? points : ['Same courses and groups as another option except for small group changes'];
}

// options: engine options ({ optionId, tags, courses, summary }); constraints: the run's enabled constraints.
// Returns { overview, perOption: [{ optionId, summary, tradeOffs }], provider, model } or throws a 503 AppError.
export async function explainOptions({ options, constraints }) {
  const ranked = [...constraints].sort((a, b) => (a.source === b.source ? (a.priority ?? 0) - (b.priority ?? 0)
    : a.source === 'preference' ? -1 : 1));
  const describe = new Map(constraints.map((constraint) => [constraint.key, describeConstraint(constraint)
    + (constraint.source === 'note' ? ' (from the student\'s note)' : '')]));
  const payload = {
    preferences: ranked.map((constraint, index) => `${index + 1}. ${describe.get(constraint.key)}`),
    options: options.map((option) => ({
      optionId: option.optionId,
      tags: option.tags.map((tag) => TAG_LABELS[tag]),
      creditHours: option.summary.creditHours,
      daysOnCampus: option.summary.daysOnCampus,
      freeDays: option.summary.freeDays.map((day) => DAY_LABELS[day]),
      earliestStart: option.summary.earliestStart === null ? null : minuteLabel(option.summary.earliestStart),
      latestEnd: option.summary.latestEnd === null ? null : minuteLabel(option.summary.latestEnd),
      idleHours: Math.round((option.summary.gapMinutes / 60) * 10) / 10,
      courses: option.courses.map((course) => ({ code: course.code, creditHours: course.creditHours, groups: groupsLabel(course.groups) })),
      differsFromOtherOptions: differences(option, options),
      preferencesMet: option.summary.met.map((key) => describe.get(key)).filter(Boolean),
      preferencesMissed: option.summary.missed.map((key) => describe.get(key)).filter(Boolean),
    })),
  };
  // A reply that fails checkExplanation is treated like a failed provider, so the next one is tried.
  const reply = await completeJson({ system: EXPLAIN_SYSTEM, user: JSON.stringify(payload), maxTokens: 1200,
    validate: (data) => checkExplanation(data, options) });
  return { ...reply.data, provider: reply.provider, model: reply.model };
}

// "Wednesday is free", "Wednesday as a free day", "free on Wednesday", "Wednesday stays free" (not negated).
const freeDayClaim = (label) => new RegExp(
  `(?<!\\bno(?:t)?\\b[^.]{0,20})(\\b${label}\\b(?:\\s+(?:is|stays|remains|kept|as|left))?(?:\\s+(?:a|an|completely|entirely))?\\s+free\\b|\\bfree\\s+(?:day\\s+)?on\\s+${label}\\b|\\bkeeps?\\s+${label}\\s+(?:as\\s+a\\s+)?free)`, 'i');

const cleanText = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Rejects a reply that misses an option, repeats one, or mentions a course code that is in no option.
export function checkExplanation(data, options) {
  const fail = () => { throw new AppError(UNAVAILABLE_MESSAGE, 503); };
  if (!data || typeof data !== 'object' || !Array.isArray(data.options)) fail();
  const ids = options.map((option) => option.optionId);
  const perOption = [];
  for (const id of ids) {
    const matches = data.options.filter((item) => item?.optionId === id);
    if (matches.length !== 1) fail();
    const summary = cleanText(matches[0].summary, 400);
    if (!summary) fail();
    const tradeOffs = (Array.isArray(matches[0].tradeOffs) ? matches[0].tradeOffs : [])
      .map((point) => cleanText(point, 160)).filter(Boolean).slice(0, 3);
    perOption.push({ optionId: id, summary, tradeOffs });
  }
  if (data.options.some((item) => !COPILOT_OPTION_IDS.includes(item?.optionId) || !ids.includes(item.optionId))) fail();
  const overview = cleanText(data.overview, 600);
  const knownCodes = new Set(options.flatMap((option) => option.courses.map((course) => normalCode(course.code))));
  const allText = [overview, ...perOption.flatMap((item) => [item.summary, ...item.tradeOffs])].join(' ');
  if ((allText.match(COURSE_CODE_PATTERN) ?? []).some((code) => !knownCodes.has(normalCode(code)))) fail();
  // An option's text may only call a day free when it is one of that option's free days.
  for (const item of perOption) {
    const option = options.find((candidate) => candidate.optionId === item.optionId);
    if (!option.summary?.freeDays) continue;
    const free = new Set(option.summary.freeDays);
    const text = [item.summary, ...item.tradeOffs].join(' ');
    if (WEEK_DAYS.some((day) => !free.has(day) && freeDayClaim(DAY_LABELS[day]).test(text))) fail();
  }
  return { overview, perOption };
}
