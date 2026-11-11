import { CourseRecord } from '../models/CourseRecord.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { mandatoryIds } from './advisingSchedule.service.js';
import { MANDATORY_REMOVAL_DEFERRAL_HOURS, MANDATORY_REMOVAL_SUBJECT_PREFIXES, SECOND_MAKEUP_MAX_FAILED_COURSES, TRANSCRIPT_SITTINGS } from '../constants/academicRules.js';

const family = (code) => MANDATORY_REMOVAL_SUBJECT_PREFIXES.find((prefix) => code?.toUpperCase().startsWith(prefix));

export async function removalEligibility(profile, term, schedule, session = null) {
  const mandatory = await mandatoryIds(profile.user, term._id, session);
  const records = await CourseRecord.find({ student: profile.user }).populate('course', 'code name creditHours').session(session).lean();
  const passed = new Map();
  const failed = new Set();
  const latest = new Map();
  for (const record of records) {
    if (!record.course) continue;
    const id = String(record.course._id);
    if (record.status === 'passed') passed.set(id, record.course);
    if (record.status === 'failed') failed.add(id);
    if (record.status === 'current') continue;
    const previous = latest.get(id);
    if (!previous || record.academicYear > previous.academicYear || record.academicYear === previous.academicYear
      && TRANSCRIPT_SITTINGS.indexOf(record.sitting) > TRANSCRIPT_SITTINGS.indexOf(previous.sitting)) latest.set(id, record);
  }
  for (const id of passed.keys()) failed.delete(id);
  const completedHours = [...passed.values()].reduce((sum, course) => sum + course.creditHours, 0);
  const scheduled = await CourseOffering.find({ _id: { $in: (schedule?.entries ?? []).map((entry) => entry.offering) } })
    .populate('course', 'code name').session(session).lean();
  const possiblePairs = new Map([...latest.values()].filter((record) => mandatory.has(String(record.course._id)))
    .map((record) => [String(record.course._id), record.course]));
  for (const offering of scheduled) if (offering.course) possiblePairs.set(String(offering.course._id), offering.course);
  const courses = [...mandatory].flatMap((id) => {
    const record = latest.get(id);
    if (!record) return [];
    const course = record.course;
    const pairs = [...possiblePairs].filter(([otherId, other]) => otherId !== id && family(course.code) && family(other.code))
      .map(([courseId, other]) => ({ courseId, code: other.code, name: other.name }));
    const firstAvailable = !['makeup1', 'makeup2'].includes(record.sitting);
    const secondAvailable = failed.has(id) && failed.size <= SECOND_MAKEUP_MAX_FAILED_COURSES && record.sitting !== 'makeup2';
    return [{ courseId: id, code: course.code, name: course.name, creditHours: course.creditHours, pairs,
      reasons: [
        { value: 'makeup1', label: 'First makeup eligibility', allowed: firstAvailable,
          explanation: firstAvailable ? 'First makeup is available for this outstanding course.' : 'A makeup attempt is already recorded for this course’s latest academic year.' },
        { value: 'makeup2', label: 'Second makeup eligibility', allowed: secondAvailable,
          explanation: `Second makeup requires an outstanding failed course and at most ${SECOND_MAKEUP_MAX_FAILED_COURSES} failed courses. Currently: ${failed.size}. A completed second makeup cannot be reused.` },
        { value: 'completedHours', label: `Defer after completing more than ${MANDATORY_REMOVAL_DEFERRAL_HOURS} hours`, allowed: completedHours > MANDATORY_REMOVAL_DEFERRAL_HOURS,
          explanation: `${completedHours} completed credit hours; more than ${MANDATORY_REMOVAL_DEFERRAL_HOURS} are required.` },
        { value: 'restrictedPair', label: 'Defer a restricted course pair', allowed: pairs.length > 0,
          explanation: 'Name the other mandatory or scheduled CS, Math or Physics course. The Coordinator must verify the university restriction.' },
      ] }];
  }).sort((a, b) => a.code.localeCompare(b.code));
  return { completedHours, failedCourses: failed.size, courses };
}
