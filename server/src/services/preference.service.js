// #57 own scheduling preferences, #58 advisor/coordinator read access.
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { SchedulingPreference } from '../models/SchedulingPreference.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { COPILOT_INTERPRET_PER_HOUR, PREFERENCE_KINDS, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';
import { interpretPreferenceText } from './copilotAi.service.js';
import { rateLimit } from './llm.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

async function requireAdvisingStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only advising students can manage their own preferences.');
  const profile = await StudentProfile.findOne({ user: actor.id }).lean();
  if (!profile) throw new NotFoundError('Your student profile is unavailable. Contact an Administrator.');
  if (profile.studentType !== 'advising') throw new ForbiddenError('Scheduling preferences are available only to advising students.');
  return profile;
}

export async function offeringsFor(term, major) {
  const offerings = await CourseOffering.find({ term, isPublished: true, 'eligibleGroups.major': major })
    .populate({ path: 'course', model: Course, select: 'code name' }).lean();
  return offerings.filter((offering) => offering.course).map((offering) => ({
    course: offering.course,
    groups: [...new Set(offering.slots.map((slot) => slot.groupNumber))].sort((a, b) => a - b),
  })).sort((a, b) => a.course.code.localeCompare(b.course.code));
}

function editable(term, now = new Date()) {
  return Boolean(term?.advisingDeadline && now < new Date(term.advisingDeadline));
}

export async function getMyPreferences(actor) {
  const profile = await requireAdvisingStudent(actor);
  const term = await findCurrentTerm({ currentOnly: true });
  const preference = term ? await SchedulingPreference.findOne({ student: actor.id, term: term._id }).lean() : null;
  const offerings = term ? await offeringsFor(term._id, profile.major) : [];
  const serverTime = new Date();
  return { term, preference, offerings, canEdit: editable(term, serverTime), serverTime,
    kinds: PREFERENCE_KINDS, weekDays: WEEK_DAYS, minutesPerDay: MINUTES_PER_DAY,
    maxNoteLength: SchedulingPreference.schema.path('note').options.maxlength };
}

export async function saveMyPreferences(input, actor) {
  const profile = await requireAdvisingStudent(actor);
  const term = await findCurrentTerm({ currentOnly: true });
  if (!term) throw new ConflictError('There is no active advising term. Preferences cannot be edited right now.');
  if (String(term._id) !== input.term) {
    throw new ConflictError('The active advising term changed. Reload your preferences before saving.');
  }
  const assertDeadline = () => {
    if (!editable(term)) throw new ConflictError('The advising deadline has passed. Your saved preferences are still available to view.');
  };
  assertDeadline();
  const groupItems = input.items.filter((item) => item.kind === 'preferredGroup');
  if (groupItems.length) {
    const offerings = await offeringsFor(term._id, profile.major);
    for (const item of groupItems) {
      const offering = offerings.find((record) => String(record.course._id) === item.course);
      if (!offering?.groups.includes(item.groupNumber)) {
        throw new BadRequestError('A preferred course group is no longer published for your major in this term. Reload the available groups and update or remove that preference.');
      }
    }
  }
  // Validate fresh data, then recheck the deadline immediately before the write.
  assertDeadline();
  const values = { items: input.items, note: input.note };
  try {
    if (input.expectedVersion === null) {
      return await SchedulingPreference.create({ student: actor.id, term: input.term, ...values });
    }
    const version = input.expectedVersion === 0
      ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: input.expectedVersion };
    const updated = await SchedulingPreference.findOneAndUpdate({ student: actor.id, term: input.term, ...version },
      { $set: values, $inc: { __v: 1 } }, { new: true, runValidators: true });
    if (!updated) throw new ConflictError('Your preferences changed in another session. Reload saved preferences before editing again.');
    return updated;
  } catch (error) {
    if (error.code === 11000) throw new ConflictError('Preferences were already submitted in another session. Reload saved preferences before editing again.');
    throw error;
  }
}

export async function getStudentPreferences(studentId) {
  const profile = await StudentProfile.findOne({ user: studentId }).select('studentType').lean();
  if (!profile) throw new NotFoundError('We could not find that student.');
  if (profile.studentType !== 'advising') throw new NotFoundError('This student is not an advising student.');

  const term = await findCurrentTerm();
  if (!term) return { preference: null, term: null };

  const preference = await SchedulingPreference.findOne({ student: studentId, term: term._id })
    .populate({ path: 'items.course', select: 'code name' })
    .lean();

  return {
    preference: preference ? {
      items: preference.items,
      note: preference.note ?? null,
      updatedAt: preference.updatedAt,
    } : null,
    term: {
      _id: String(term._id),
      academicYear: term.academicYear,
      season: term.season,
    },
  };
}

// Schedule Copilot C1: suggested preferences from the student's own words. Nothing is saved; the student
// reviews the suggestions, adds them to the form and saves as usual.
export async function interpretMyPreferences(text, actor) {
  const profile = await requireAdvisingStudent(actor);
  const term = await findCurrentTerm({ currentOnly: true });
  if (!term) throw new ConflictError('There is no active advising term. Preferences cannot be edited right now.');
  if (!editable(term)) throw new ConflictError('The advising deadline has passed, so preferences can no longer be changed.');
  rateLimit(actor.id, 'interpret', COPILOT_INTERPRET_PER_HOUR);
  const offerings = await offeringsFor(term._id, profile.major);
  const result = await interpretPreferenceText({
    text,
    courses: offerings.map(({ course, groups }) => ({ id: String(course._id), code: course.code, name: course.name, groups })),
  });
  return { items: result.items, unmatched: result.unmatched, ai: { provider: result.provider, model: result.model } };
}
