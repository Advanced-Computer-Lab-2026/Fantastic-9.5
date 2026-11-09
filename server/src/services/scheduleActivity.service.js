// #123 the automatically recorded history of schedule processing and reopening actions.
import mongoose from 'mongoose';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

const PAGE_SIZE = 25;
const STAFF_FIELDS = 'fullName email role';

// Called by the processing (#81) and reopening (#82) services, with their transaction session, so the
// entry is written atomically with the action it describes. `actor` is req.user, never client input.
export async function recordScheduleActivity({ studentId, termId, action, actor, reopenReason = null }, { session } = {}) {
  const processedBefore = await ScheduleActivity.countDocuments(
    { student: studentId, term: termId, action: 'processed' }, { session });
  if (action === 'reopened' && processedBefore === 0) {
    throw new BadRequestError('Only a processed schedule can be reopened.');
  }
  const [entry] = await ScheduleActivity.create([{
    student: studentId,
    term: termId,
    action,
    scheduleVersion: action === 'processed' ? processedBefore + 1 : processedBefore,
    performedBy: actor.id,
    performedByRole: actor.role,
    reopenReason: action === 'reopened' ? reopenReason : null,
  }], { session });
  return entry;
}

async function studentIdsOf(filter) {
  const profiles = await StudentProfile.find(filter).select('user').lean();
  return profiles.map((profile) => profile.user);
}

function present(entry, studentIds) {
  return {
    id: String(entry._id),
    studentUserId: String(entry.student._id),
    studentId: studentIds.get(String(entry.student._id)) ?? null,
    studentName: entry.student.fullName,
    action: entry.action,
    scheduleVersion: entry.scheduleVersion,
    term: entry.term ? { academicYear: entry.term.academicYear, season: entry.term.season } : null,
    staff: {
      fullName: entry.performedBy?.fullName ?? 'Unknown staff member',
      email: entry.performedBy?.email ?? '',
      role: entry.performedByRole,
    },
    reopenReason: entry.reopenReason,
    performedAt: entry.createdAt,
  };
}

// Newest first. Without `studentUserId` this is the global history of all advising students.
export async function listScheduleActivity({ studentUserId, page = 1 }) {
  const query = {};
  if (studentUserId) {
    const profile = await StudentProfile.findOne({ user: studentUserId }).select('studentType').lean();
    if (!profile) throw new NotFoundError('That student could not be found.');
    if (profile.studentType !== 'advising') {
      throw new BadRequestError('Only advising students have schedule processing history.');
    }
    query.student = new mongoose.Types.ObjectId(studentUserId);
  } else {
    query.student = { $in: await studentIdsOf({ studentType: 'advising' }) };
  }

  const [total, entries] = await Promise.all([
    ScheduleActivity.countDocuments(query),
    ScheduleActivity.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
      .populate('student', 'fullName').populate('performedBy', STAFF_FIELDS).populate('term', 'academicYear season').lean(),
  ]);
  const profiles = await StudentProfile.find({ user: { $in: entries.map((entry) => entry.student._id) } })
    .select('user studentId').lean();
  const studentIds = new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));

  return { items: entries.map((entry) => present(entry, studentIds)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
