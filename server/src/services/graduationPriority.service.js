// Graduation-priority flags for seat management. A student needs a course to graduate when they are
// in the final curriculum semester of their major, or the course is on their accepted graduation plan
// for this term. Flags are derived on every read, never stored.
import { Course } from '../models/Course.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { StudentProfile } from '../models/StudentProfile.js';

export const PRIORITY_REASONS = {
  finalSemester: 'In the final semester of their major',
  graduationPlan: 'On their accepted graduation plan for this term',
};

// Highest curriculum semester per major, from the catalogue (e.g. { CS: 10, DMET: 10 }).
async function finalSemesters(session = null) {
  const rows = await Course.aggregate([
    { $unwind: '$curriculum' },
    { $group: { _id: '$curriculum.major', semester: { $max: '$curriculum.semester' } } },
  ]).session(session);
  return new Map(rows.map((row) => [row._id, row.semester]));
}

// Map of student user id → { flagged, reasons: [label] } for one course in one term.
export async function graduationPriority(studentIds, courseId, term, session = null) {
  const ids = [...new Set((studentIds ?? []).map(String))];
  const result = new Map(ids.map((id) => [id, { flagged: false, reasons: [] }]));
  if (!ids.length) return result;
  const [profiles, finals, plans] = await Promise.all([
    StudentProfile.find({ user: { $in: ids } }).select('user major currentSemester').session(session).lean(),
    finalSemesters(session),
    GraduationPlan.find({ student: { $in: ids }, decision: 'accepted', submittedAt: { $ne: null } })
      .select('student terms decidedAt').sort({ decidedAt: -1 }).session(session).lean(),
  ]);
  for (const profile of profiles) {
    const final = finals.get(profile.major);
    if (final && profile.currentSemester >= final) result.get(String(profile.user))?.reasons.push(PRIORITY_REASONS.finalSemester);
  }
  // Only the most recently accepted plan of each student counts.
  const latest = new Map();
  for (const plan of plans) if (!latest.has(String(plan.student))) latest.set(String(plan.student), plan);
  for (const [student, plan] of latest) {
    const planned = plan.terms.some((item) => item.academicYear === term.academicYear && item.season === term.season
      && item.courses.some((course) => String(course) === String(courseId)));
    if (planned) result.get(student)?.reasons.push(PRIORITY_REASONS.graduationPlan);
  }
  for (const value of result.values()) value.flagged = value.reasons.length > 0;
  return result;
}
