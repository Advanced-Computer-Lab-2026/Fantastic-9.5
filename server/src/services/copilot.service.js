// Schedule Copilot for Advisors and Coordinators: constraints from the student's preferences and note,
// option generation, run history and atomic application to the advising draft.
// Access, draft versions and seats reuse the advising schedule services, so Copilot follows exactly the
// same rules as building a draft by hand: the engine proposes, collectValidationIssues checks every option,
// and saveEntries applies one in a single transaction that claims and releases seats atomically.
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { CopilotRun } from '../models/CopilotRun.js';
import {
  COPILOT_GENERATE_PER_HOUR, COPILOT_INTERPRET_PER_HOUR, COPILOT_RUN_TTL_MINUTES, SLOT_TYPES, WEEK_DAYS,
} from '../constants/academicRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { requiredSlotTypes } from '../utils/scheduleEntries.js';
import { allowanceFor, getContext, getDraft, saveEntries } from './advisingSchedule.service.js';
import { collectValidationIssues } from './advisingValidation.service.js';
import { explainOptions, interpretPreferenceText } from './copilotAi.service.js';
import { generateOptions } from './copilotEngine.js';
import { configuredProviders, rateLimit } from './llm.service.js';
import { offeringsFor } from './preference.service.js';

const RUN_TTL_MS = COPILOT_RUN_TTL_MINUTES * 60 * 1000;
const isExpired = (run, now = Date.now()) => now - new Date(run.createdAt).getTime() > RUN_TTL_MS;

export function runOutcome(run) {
  if (run.appliedAt) return 'applied';
  return run.options?.length ? 'notApplied' : 'noOptions';
}

const plainSession = ({ day, startMinute, endMinute, room }) => ({ day, startMinute, endMinute, room: room ?? '' });

// The shape every Copilot screen reads (see docs/SCHEDULE_COPILOT_PLAN.md, section 7.2).
export function toRunDto(run) {
  const createdBy = run.createdBy && typeof run.createdBy === 'object' && run.createdBy.fullName
    ? { id: String(run.createdBy._id), fullName: run.createdBy.fullName, role: run.createdByRole }
    : { id: String(run.createdBy), fullName: null, role: run.createdByRole };
  return {
    id: String(run._id),
    studentId: String(run.student?._id ?? run.student),
    termId: String(run.term?._id ?? run.term),
    createdAt: run.createdAt,
    expiresAt: new Date(new Date(run.createdAt).getTime() + RUN_TTL_MS),
    createdBy,
    draftVersion: run.draftVersion,
    settings: { keepExistingCourses: run.settings?.keepExistingCourses !== false },
    constraints: (run.constraints ?? []).map((item) => ({
      key: item.key, source: item.source, priority: item.priority ?? null, kind: item.kind,
      day: item.day ?? null, startMinute: item.startMinute ?? null, endMinute: item.endMinute ?? null,
      course: item.course ? { _id: String(item.course), code: item.courseCode ?? '' } : null,
      groupNumber: item.groupNumber ?? null, quote: item.quote ?? null, enabled: item.enabled !== false,
    })),
    options: (run.options ?? []).map((option) => ({
      optionId: option.optionId,
      tags: option.tags ?? [],
      courses: option.courses.map((course) => ({
        courseId: String(course.course), offeringId: String(course.offering), code: course.code, name: course.name,
        creditHours: course.creditHours, role: course.role, extraHours: Boolean(course.extraHoursRequest),
        groups: course.groups.map((group) => ({ type: group.type, slotId: String(group.slotId), groupNumber: group.groupNumber,
          sessions: group.sessions.map(plainSession) })),
      })),
      summary: option.summary,
      warnings: option.warnings ?? [],
    })),
    noOptionReasons: run.noOptionReasons ?? [],
    warnings: run.warnings ?? [],
    search: run.search,
    explanation: {
      source: run.explanation?.source ?? 'unavailable',
      provider: run.explanation?.provider ?? null,
      model: run.explanation?.model ?? null,
      overview: run.explanation?.overview ?? '',
      perOption: (run.explanation?.perOption ?? []).map(({ optionId, summary, tradeOffs }) => ({ optionId, summary, tradeOffs })),
    },
    outcome: runOutcome(run),
    appliedOptionId: run.appliedOptionId ?? null,
    appliedAt: run.appliedAt ?? null,
  };
}

function preferenceConstraints(preference) {
  return (preference?.items ?? []).map((item, index) => ({
    key: `pref-${index}`, source: 'preference', priority: index, kind: item.kind,
    day: item.day ?? null, startMinute: item.startMinute ?? null, endMinute: item.endMinute ?? null,
    course: item.course ? { _id: String(item.course._id ?? item.course), code: item.course.code ?? '', name: item.course.name ?? '' } : null,
    groupNumber: item.groupNumber ?? null, quote: null, enabled: true,
  }));
}

const constraintKey = ({ kind, day, startMinute, endMinute, course, groupNumber }) => JSON.stringify([kind, day ?? null,
  startMinute ?? null, endMinute ?? null, course ? String(course._id ?? course) : null, groupNumber ?? null]);

// The constraints a run really uses. Ranked preferences always come from what the student saved now, in its
// order, so a list the student changed after the panel loaded (or after an earlier run) is never used stale;
// from the request only the Advisor's choices are taken: which constraints are switched off (matched by
// content, not position) and the note constraints, kept only while the student still has a note.
export function currentConstraints(preference, requested) {
  const switchedOff = new Set(requested.filter((item) => !item.enabled).map(constraintKey));
  const ranked = preferenceConstraints(preference).map((item) => ({
    ...item, course: item.course ? item.course._id : null, enabled: !switchedOff.has(constraintKey(item)),
  }));
  const rankedKeys = new Set(ranked.map(constraintKey));
  const fromNote = preference?.note?.trim()
    ? requested.filter((item) => item.source === 'note' && !rankedKeys.has(constraintKey(item))) : [];
  return [...ranked, ...fromNote];
}

function assertEditableDraft(schedule, expectedVersion) {
  if (!schedule) throw new ConflictError('Create a draft schedule before using Copilot.');
  if (schedule.readyForReviewAt || schedule.processedAt) {
    throw new ConflictError('This schedule is no longer an editable draft. Reopen it to use Copilot.');
  }
  if (expectedVersion !== undefined && (schedule.__v ?? 0) !== expectedVersion) {
    throw new ConflictError('This draft changed in another session. Reload it and try again.');
  }
}

async function latestRunFor(studentId, termId) {
  const run = await CopilotRun.findOne({ student: studentId, term: termId }).sort({ createdAt: -1 })
    .populate('createdBy', 'fullName').lean();
  return run && !isExpired(run) ? toRunDto(run) : null;
}

// C2: what Copilot will use for this student, plus the latest unexpired run so a reload keeps the results.
export async function getCopilotContext(studentId, actor) {
  const view = await getDraft(studentId, actor);
  const schedule = view.schedule;
  return {
    term: view.term,
    draft: {
      exists: Boolean(schedule),
      version: schedule?.version ?? null,
      editable: Boolean(schedule && !schedule.readyForReviewAt && !schedule.processedAt),
    },
    creditHours: view.creditHours,
    constraints: preferenceConstraints(view.preference),
    note: view.preference?.note?.trim() ? { text: view.preference.note.trim() } : null,
    aiAvailable: configuredProviders().length > 0,
    latestRun: await latestRunFor(studentId, view.term.id),
  };
}

// C2: constraints the AI reads from the student's free-text note. Nothing is saved.
// Copilot reads the note on its own each time the panel opens, so a reading is kept until the note
// changes: reopening the panel neither waits for the AI again nor counts against the hourly limit.
const NOTE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NOTE_CACHE_MAX = 500;
const noteReadings = new Map();

export function clearNoteReadings() { noteReadings.clear(); }

export async function readNoteOnce(cacheKey, read) {
  const cached = noteReadings.get(cacheKey);
  if (cached && Date.now() - cached.at < NOTE_CACHE_TTL_MS) return cached.result;
  const result = await read();
  if (noteReadings.size >= NOTE_CACHE_MAX) noteReadings.delete(noteReadings.keys().next().value);
  noteReadings.set(cacheKey, { at: Date.now(), result });
  return result;
}

export async function readNoteConstraints(studentId, actor) {
  const { profile, term } = await getContext(studentId, actor);
  const view = await getDraft(studentId, actor);
  const note = view.preference?.note?.trim();
  if (!note) throw new BadRequestError('This student has not written a note.');
  const cacheKey = `${studentId}:${term._id}:${createHash('sha256').update(note).digest('hex')}`;
  const offerings = await offeringsFor(term._id, profile.major);
  const result = await readNoteOnce(cacheKey, () => {
    rateLimit(actor.id, 'interpret', COPILOT_INTERPRET_PER_HOUR);
    return interpretPreferenceText({
      text: note,
      courses: offerings.map(({ course, groups }) => ({ id: String(course._id), code: course.code, name: course.name, groups })),
    });
  });
  const names = new Map(offerings.map(({ course }) => [String(course._id), course.name]));
  // A wish the student already ranked is not added twice.
  const ranked = new Set(preferenceConstraints(view.preference).map(constraintKey));
  const fresh = result.items.filter((item) => !ranked.has(constraintKey(item)));
  return {
    alreadyRanked: result.items.length - fresh.length,
    constraints: fresh.map((item, index) => ({
      key: `note-${index}`, source: 'note', priority: null, kind: item.kind,
      day: item.day ?? null, startMinute: item.startMinute ?? null, endMinute: item.endMinute ?? null,
      course: item.course ? { _id: item.course, code: item.courseCode, name: names.get(item.course) ?? '' } : null,
      groupNumber: item.groupNumber ?? null, quote: item.quote ?? null, enabled: true,
    })),
    unmatched: result.unmatched,
    ai: { provider: result.provider, model: result.model },
  };
}

const idOf = (value) => (value ? String(value) : null);

function groupsOf(offering) {
  return Object.fromEntries(SLOT_TYPES.map((type) => [type, offering.slots.filter((slot) => slot.type === type)
    .sort((a, b) => a.groupNumber - b.groupNumber)
    .map((slot) => ({ slotId: String(slot._id), groupNumber: slot.groupNumber, sessions: slot.sessions.map(plainSession),
      remaining: slot.capacity - slot.assignedCount }))]));
}

// Turns the draft view into engine input. Draft courses whose offering is gone or unpublished cannot be kept.
async function engineInput(view, schedule, profile, term) {
  const mandatoryIds = new Set(view.mandatoryCourses.map((course) => course.courseId));
  const descriptors = new Map();
  for (const entry of schedule.entries) {
    descriptors.set(String(entry.offering), { entry, role: entry.extraHoursRequest ? 'locked' : null });
  }
  for (const course of view.mandatoryCourses) {
    if (!descriptors.has(course.offeringId)) descriptors.set(course.offeringId, { entry: null, role: 'mandatory' });
  }
  for (const course of view.eligibleCourses) {
    if (!descriptors.has(course.offeringId)) descriptors.set(course.offeringId, { entry: null, role: 'optional' });
  }
  const offerings = await CourseOffering.find({ _id: { $in: [...descriptors.keys()] } })
    .populate('course', 'code name creditHours lectureHours tutorialHours labHours curriculum').lean();
  const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const courses = [];
  const reasons = [];
  const warnings = [];
  for (const [offeringId, { entry, role: presetRole }] of descriptors) {
    const offering = byId.get(offeringId);
    const usable = offering?.course && offering.isPublished && String(offering.term) === String(term._id);
    const courseId = offering?.course ? String(offering.course._id) : null;
    const role = presetRole ?? (mandatoryIds.has(courseId) ? 'mandatory' : 'kept');
    if (!usable) {
      const code = offering?.course?.code ?? 'A course in this draft';
      if (role === 'kept') warnings.push(`${code} is no longer published for this term, so Copilot left it out.`);
      else reasons.push(`${code} is no longer published for this term. Ask an Administrator to publish it again.`);
      continue;
    }
    const currentSlots = Object.fromEntries(SLOT_TYPES.filter((type) => entry?.[`${type}Slot`])
      .map((type) => [type, String(entry[`${type}Slot`])]));
    courses.push({
      courseId, offeringId, code: offering.course.code, name: offering.course.name, creditHours: offering.course.creditHours,
      role, extraHoursRequest: idOf(entry?.extraHoursRequest),
      recommendedSemester: offering.course.curriculum?.find((item) => item.major === profile.major)?.semester ?? null,
      requiredTypes: requiredSlotTypes(offering), groups: groupsOf(offering), currentSlots,
      fixedSlots: role === 'locked' ? currentSlots : undefined,
    });
  }
  return { courses, reasons, warnings };
}

export function entriesOf(option) {
  return option.courses.map((course) => ({
    offering: String(course.offeringId ?? course.offering),
    ...Object.fromEntries(course.groups.map((group) => [`${group.type}Slot`, String(group.slotId)])),
    ...(course.extraHoursRequest ? { extraHoursRequest: String(course.extraHoursRequest) } : {}),
  }));
}

// Blocking draft issues, except capacity: seats are checked by the engine and claimed atomically on apply.
const blockingIssues = (issues) => issues.filter((issue) => issue.severity === 'blocking' && issue.type !== 'capacity');

async function storedConstraints(constraints) {
  const courseIds = constraints.filter((item) => item.course).map((item) => item.course);
  const courses = courseIds.length ? await Course.find({ _id: { $in: courseIds } }).select('code').lean() : [];
  const codes = new Map(courses.map((course) => [String(course._id), course.code]));
  return constraints.map((item) => ({
    ...item,
    ...(item.course ? { courseCode: codes.get(item.course) ?? '' } : {}),
  }));
}

// C3, C4, C6: builds, validates, explains and records up to three options for the draft.
export async function generateRun(studentId, input, actor) {
  const started = Date.now();
  const { profile, term, schedule } = await getContext(studentId, actor);
  assertEditableDraft(schedule, input.expectedVersion);
  rateLimit(actor.id, 'generate', COPILOT_GENERATE_PER_HOUR);
  const view = await getDraft(studentId, actor);
  const constraints = await storedConstraints(currentConstraints(view.preference, input.constraints));
  const enabled = constraints.filter((item) => item.enabled);
  const { courses, reasons: inputReasons, warnings: inputWarnings } = await engineInput(view, schedule, profile, term);
  const allowance = { ...allowanceFor(profile), extraHours: view.creditHours.extra,
    onProbation: profile.academicStanding === 'probation' };
  const result = inputReasons.length
    ? { options: [], reasons: inputReasons, warnings: [], stats: { courseSetsTried: 0, nodesVisited: 0, truncated: false } }
    : generateOptions({ courses, constraints: enabled, allowance: { allowedHours: allowance.allowedHours,
      extraHours: allowance.extraHours, onProbation: allowance.onProbation },
    settings: { keepExistingCourses: input.keepExistingCourses }, weekDays: WEEK_DAYS });

  const options = [];
  let rejectedIssue = null;
  for (const option of result.options) {
    const issues = await collectValidationIssues(profile, term, { entries: entriesOf(option), bachelorProject: schedule.bachelorProject });
    const blocking = blockingIssues(issues);
    if (blocking.length) {
      rejectedIssue ??= blocking[0].message;
      console.warn('[copilot] option rejected by draft validation:', blocking.map((issue) => issue.type).join(', '));
      continue;
    }
    options.push({ ...option, warnings: issues.filter((issue) => issue.severity === 'warning').map((issue) => issue.message) });
  }
  options.forEach((option, index) => { option.optionId = ['A', 'B', 'C'][index]; });
  if (result.options.length && options.length < result.options.length) {
    options.forEach((option) => { option.tags = option.tags.filter((tag) => tag !== 'bestMatch'); });
    if (options[0]) options[0].tags.unshift('bestMatch');
  }
  const noOptionReasons = options.length ? [] : result.reasons.length ? result.reasons
    : [`Copilot could not build an option that passes the draft checks: ${rejectedIssue}`];

  let explanation = { source: 'unavailable', provider: null, model: null, overview: '', perOption: [] };
  if (options.length) {
    try {
      const ai = await explainOptions({ options, constraints: enabled });
      explanation = { source: 'ai', provider: ai.provider, model: ai.model, overview: ai.overview, perOption: ai.perOption };
    } catch (error) {
      if (!error?.statusCode) console.warn('[copilot] explanation failed:', error?.message);
    }
  }

  const run = await CopilotRun.create({
    student: studentId, term: term._id, createdBy: actor.id, createdByRole: actor.role,
    draftVersion: schedule.__v ?? 0, settings: { keepExistingCourses: input.keepExistingCourses }, constraints,
    options: options.map((option) => ({
      optionId: option.optionId, tags: option.tags, score: option.score, summary: option.summary, warnings: option.warnings,
      courses: option.courses.map((course) => ({ course: course.courseId, offering: course.offeringId, code: course.code,
        name: course.name, creditHours: course.creditHours, role: course.role, extraHoursRequest: course.extraHoursRequest,
        groups: course.groups })),
    })),
    noOptionReasons,
    warnings: [...inputWarnings, ...result.warnings],
    search: { ...result.stats, durationMs: Date.now() - started },
    explanation,
  });
  const saved = await CopilotRun.findById(run._id).populate('createdBy', 'fullName').lean();
  return toRunDto(saved);
}

async function loadRunWithAccess(runId, actor) {
  if (!mongoose.isValidObjectId(runId)) throw new BadRequestError('Choose a valid Copilot run.');
  const run = await CopilotRun.findById(runId).populate('createdBy', 'fullName').lean();
  if (!run) throw new NotFoundError('This Copilot run could not be found.');
  // Same access as the schedule builder: assigned Advisor or any Coordinator.
  await getContext(String(run.student), actor);
  return run;
}

export async function getRun(runId, actor) {
  return toRunDto(await loadRunWithAccess(runId, actor));
}

// C5: replaces the draft's courses and groups with one option in a single transaction.
export async function applyRun(runId, { optionId, expectedVersion }, actor) {
  const run = await loadRunWithAccess(runId, actor);
  const option = run.options.find((item) => item.optionId === optionId);
  if (!option) throw new BadRequestError(`Option ${optionId} is not part of this Copilot run. Choose one of the listed options.`);
  if (run.appliedAt) throw new ConflictError(`Option ${run.appliedOptionId} from this run was already applied. Generate new options to change the draft again.`);
  if (isExpired(run)) throw new ConflictError(`These options are more than ${COPILOT_RUN_TTL_MINUTES} minutes old. Generate new options.`);
  const entries = entriesOf({ courses: option.courses.map((course) => ({ ...course, offeringId: course.offering })) });

  const draft = await saveEntries(String(run.student), actor, expectedVersion, async ({ profile, term, schedule, session }) => {
    if ((schedule.__v ?? 0) !== run.draftVersion) {
      throw new ConflictError('The draft changed after these options were generated. Generate new options.');
    }
    const issues = blockingIssues(await collectValidationIssues(profile, term, { entries, bachelorProject: schedule.bachelorProject }, session));
    if (issues.length) {
      throw new ConflictError('This option is no longer valid. Generate new options.', issues.map((issue) => issue.message));
    }
    const marked = await CopilotRun.updateOne({ _id: run._id, appliedAt: null },
      { $set: { appliedOptionId: optionId, appliedAt: new Date(), appliedBy: actor.id } }, { session });
    if (marked.modifiedCount !== 1) throw new ConflictError('An option from this run was already applied. Reload Copilot.');
    return entries;
  });
  const updated = await CopilotRun.findById(run._id).populate('createdBy', 'fullName').lean();
  return { draft, run: toRunDto(updated) };
}
