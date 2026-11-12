import { AcademicTerm } from '../models/AcademicTerm.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { Notification } from '../models/Notification.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { ADVISING_REMINDER_LEAD_HOURS, ADVISING_REMINDER_PREVIEW_STUDENTS, UNIVERSITY_TIMEZONE } from '../constants/academicRules.js';

const HOUR_MS = 60 * 60 * 1000;
const windows = [...ADVISING_REMINDER_LEAD_HOURS].sort((a, b) => a - b);
const deadlineFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: UNIVERSITY_TIMEZONE });

async function openStudents(termId) {
  const schedules = await Schedule.find({ term: termId, processedAt: null }).select('_id student readyForReviewAt').lean();
  if (!schedules.length) return [];
  const profiles = await StudentProfile.find({ user: { $in: schedules.map((schedule) => schedule.student) },
    studentType: 'advising', enrollmentStatus: 'active' })
    .select('user studentId currentAdvisor')
    .populate({ path: 'user', match: { role: 'student', isActive: true }, select: 'fullName' })
    .populate({ path: 'currentAdvisor', match: { role: 'advisor', isActive: true }, select: '_id' }).lean();
  const scheduleOf = new Map(schedules.map((schedule) => [String(schedule.student), schedule]));
  return profiles.filter((profile) => profile.user).map((profile) => ({
    studentId: profile.studentId, name: profile.user.fullName,
    advisor: profile.currentAdvisor ? String(profile.currentAdvisor._id) : null,
    status: scheduleOf.get(String(profile.user._id)).readyForReviewAt ? 'Ready for Student Review' : 'Draft',
  })).sort((a, b) => a.studentId.localeCompare(b.studentId));
}

function messageFor(students, term, deadline, role) {
  const season = term.season[0].toUpperCase() + term.season.slice(1);
  const preview = students.slice(0, ADVISING_REMINDER_PREVIEW_STUDENTS)
    .map((student) => `${student.name} (${student.studentId}) — ${student.status}`).join('\n');
  const more = students.length > ADVISING_REMINDER_PREVIEW_STUDENTS
    ? `\nAnd ${students.length - ADVISING_REMINDER_PREVIEW_STUDENTS} more. See the student directory for the full list.` : '';
  return `${students.length} advising schedule${students.length === 1 ? ' is' : 's are'} still open for ${season} ${term.academicYear}`
    + `${role === 'advisor' ? ' among your current advisees' : ''}.\n`
    + `Advising deadline: ${deadlineFormat.format(deadline)} (${UNIVERSITY_TIMEZONE}).\n\n`
    + `${preview}${more}\n\nOpen the student directory to resolve outstanding decisions, validate and process the schedules before the deadline.`;
}

// #121: one summary per staff member, term, deadline and reminder window. Notifications
// are a snapshot at this check; no schedule, seat or academic record is changed.
export async function runAdvisingDeadlineReminders() {
  const now = new Date();
  const terms = await AcademicTerm.find({ advisingDeadline: { $gt: now,
    $lte: new Date(now.getTime() + Math.max(...windows) * HOUR_MS) } })
    .select('_id academicYear season advisingDeadline').lean();
  const result = { created: 0, alreadySent: 0, failed: 0 };
  if (!terms.length) return result;
  // The existing unique (recipient, dedupeKey) index protects concurrent upserts.
  await Notification.init();
  const coordinators = await User.find({ role: 'coordinator', isActive: true }).select('_id').lean();
  const memberships = await AdvisorProfile.find({ removedAt: null }).select('user').lean();
  const advisors = new Set(memberships.map((membership) => String(membership.user)));
  for (const term of terms) {
    const deadline = new Date(term.advisingDeadline);
    const hours = windows.find((window) => deadline - now <= window * HOUR_MS);
    const students = await openStudents(term._id);
    if (!students.length) continue;
    const recipients = new Map(coordinators.map((coordinator) => [String(coordinator._id), { role: 'coordinator', students }]));
    for (const student of students) {
      if (!student.advisor || !advisors.has(student.advisor)) continue;
      if (!recipients.has(student.advisor)) recipients.set(student.advisor, { role: 'advisor', students: [] });
      recipients.get(student.advisor).students.push(student);
    }
    for (const [recipient, scope] of recipients) {
      if (new Date() >= deadline) break;
      const dedupeKey = `advisingDeadline:${term._id}:${deadline.toISOString()}:${hours}h`;
      try {
        const written = await Notification.updateOne({ recipient, dedupeKey }, { $setOnInsert: {
          recipient, dedupeKey,
          title: `Advising deadline within ${hours} hours`,
          message: messageFor(scope.students, term, deadline, scope.role),
          related: { kind: 'academicTerm', item: term._id },
        } }, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
        if (written.upsertedCount) result.created += 1;
        else result.alreadySent += 1;
      } catch (error) {
        if (error.code === 11000) result.alreadySent += 1;
        else result.failed += 1;
      }
    }
  }
  return result;
}
