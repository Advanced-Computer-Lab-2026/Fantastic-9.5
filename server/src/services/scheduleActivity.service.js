// #123 the automatically recorded history of schedule processing and reopening actions.
import mongoose from 'mongoose';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { SCHEDULE_ACTIVITY_ACTIONS } from '../constants/academicRules.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { neutraliseFormula } from '../utils/csv.js';

const PAGE_SIZE = 25;
const STAFF_FIELDS = 'fullName email role';

// Called by the processing (#81) and reopening (#82) services, with their transaction session, so the
// entry is written atomically with the action it describes. `actor` is req.user, never client input.
export async function recordScheduleActivity({ studentId, termId, action, actor, reopenReason = null, processedSchedule = null }, { session } = {}) {
  const latest = await ScheduleActivity.findOne({ student: studentId, term: termId })
    .sort({ scheduleVersion: -1 }).session(session ?? null).lean();
  // Existing processed schedules may predate activity logging. Their first reopening
  // records version 1 without inventing a historical processing event.
  const legacyProcessed = processedSchedule?.processedAt
    && String(processedSchedule.student) === String(studentId) && String(processedSchedule.term) === String(termId);
  const processedBefore = latest?.scheduleVersion ?? (legacyProcessed ? 1 : 0);
  if (action === 'reopened' && !processedBefore) {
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

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// #124 filters (action type, inclusive date range) and #125 search (student ID or GUC email, or staff name / GUC email).
async function applyFilters(query, { action, from, to, search }) {
  if (action) {
    if (!SCHEDULE_ACTIVITY_ACTIONS.includes(action)) throw new BadRequestError('That action type is not valid.');
    query.action = action;
  }
  if (from || to) {
    // Days are campus days (Africa/Cairo), so an entry at 00:30 Cairo time belongs to that day.
    const start = from ? startOfCampusDay(from) : null;
    const end = to ? startOfCampusDay(to, 1) : null;
    if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) {
      throw new BadRequestError('The date range is not valid.');
    }
    if (start && end && start >= end) throw new BadRequestError('The start date must not be after the end date.');
    query.createdAt = { ...(start && { $gte: start }), ...(end && { $lt: end }) };
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const [studentIds, studentsByEmail, staff] = await Promise.all([
      studentIdsOf({ studentId: pattern }),
      User.find({ role: 'student', email: pattern }).select('_id').lean(),
      User.find({ role: { $ne: 'student' }, $or: [{ fullName: pattern }, { email: pattern }] }).select('_id').lean(),
    ]);
    const students = [...studentIds, ...studentsByEmail.map((user) => user._id)];
    const matches = { $or: [{ student: { $in: students } }, { performedBy: { $in: staff.map((user) => user._id) } }] };
    query.$and = [...(query.$and ?? []), matches];
  }
}

// Newest first. Without `studentUserId` this is the global history of all advising students.
export async function listScheduleActivity({ studentUserId, page = 1, ...filters }) {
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
  await applyFilters(query, filters);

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

export async function exportScheduleActivity({ studentUserId, page = 1, ...filters }) {
  const query = { student: { $in: await studentIdsOf({ studentType: 'advising' }) } };
  if (studentUserId) query.student = studentUserId;
  await applyFilters(query, filters);
  const entries = await ScheduleActivity.find(query).sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
    .populate('student', 'fullName').populate('performedBy', STAFF_FIELDS).populate('term', 'academicYear season').lean();
  const profiles = await StudentProfile.find({ user: { $in: entries.map((entry) => entry.student._id) } }).select('user studentId').lean();
  const studentIds = new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
  const rows = entries.map((entry) => present(entry, studentIds));
  const escape = (value) => `"${neutraliseFormula(value).replaceAll('"', '""')}"`;
  const header = ['Student ID', 'Student', 'Action', 'Schedule version', 'Staff member', 'Staff email', 'Role', 'Term', 'Performed at', 'Reopening reason'];
  const lines = rows.map((row) => [
    row.studentId, row.studentName, row.action, row.scheduleVersion, row.staff.fullName, row.staff.email,
    row.staff.role, row.term ? `${row.term.season} ${row.term.academicYear}` : '', row.performedAt, row.reopenReason,
  ].map(escape).join(','));
  return [header.map(escape).join(','), ...lines].join('\r\n');
}
