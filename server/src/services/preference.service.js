// #57 own scheduling preferences, #58 advisor/coordinator read access.
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { SchedulingPreference } from '../models/SchedulingPreference.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { PREFERENCE_KINDS, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

async function requireAdvisingStudent(actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only advising students can manage their own preferences.');
  const profile = await StudentProfile.findOne({ user: actor.id }).lean();
  if (!profile) throw new NotFoundError('Your student profile is unavailable. Contact an Administrator.');
  if (profile.studentType !== 'advising') throw new ForbiddenError('Scheduling preferences are available only to advising students.');
  return profile;
}

async function offeringsFor(term, major) {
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

export async function getMyPreferences(termId, actor) {
  const profile = await requireAdvisingStudent(actor);
  const terms = await AcademicTerm.find().sort({ termStartDate: -1 })
    .select('academicYear season termStartDate termEndDate advisingDeadline').lean();
  const now = new Date();
  const term = termId ? terms.find((item) => String(item._id) === termId)
    : terms.find((item) => item.termStartDate <= now && item.termEndDate >= now)
      ?? terms.filter((item) => item.termStartDate > now).at(-1) ?? terms[0] ?? null;
  if (termId && !term) throw new NotFoundError('This academic term no longer exists. Choose another term.');
  const preference = term ? await SchedulingPreference.findOne({ student: actor.id, term: term._id }).lean() : null;
  const offerings = term ? await offeringsFor(term._id, profile.major) : [];
  return { terms, term, preference, offerings, canEdit: editable(term), serverTime: new Date(),
    kinds: PREFERENCE_KINDS, weekDays: WEEK_DAYS, minutesPerDay: MINUTES_PER_DAY,
    maxNoteLength: SchedulingPreference.schema.path('note').options.maxlength };
}

export async function saveMyPreferences(input, actor) {
  const profile = await requireAdvisingStudent(actor);
  const term = await AcademicTerm.findById(input.term).lean();
  if (!term) throw new NotFoundError('This academic term no longer exists. Choose another term.');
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
