import { REQUEST_DECISIONS } from '../constants/academicRules.js';
import { Course } from '../models/Course.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { matchEveryWord } from '../utils/search.js';

const PAGE_SIZE = 20;

const REQUEST_POPULATE = [
  { path: 'student', select: 'fullName email' },
  { path: 'course', select: 'code name' },
  { path: 'term', select: 'academicYear season' },
  { path: 'requestedBy', select: 'fullName email' },
];

function requireCoordinator(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can view mandatory-course removal requests.');
}

function filterQuery({ advisor, status, from, to }) {
  const query = {};
  if (advisor) query.requestedBy = advisor;
  if (status) {
    if (status !== 'pending' && !REQUEST_DECISIONS.includes(status)) throw new BadRequestError('That request status is not valid.');
    query.decision = status === 'pending' ? null : status;
  }
  const start = from ? startOfCampusDay(from) : null;
  const end = to ? startOfCampusDay(to, 1) : null;
  if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) {
    throw new BadRequestError('Enter valid submission dates.');
  }
  if (start && end && start >= end) throw new BadRequestError('The start date must not be after the end date.');
  if (start || end) query.createdAt = { ...(start && { $gte: start }), ...(end && { $lt: end }) };
  return query;
}

// #66 one search word matches the student's ID, the course code, the student's GUC email,
// or the requesting Advisor's name or GUC email.
async function searchCondition(pattern) {
  const [profiles, courses, students, advisors] = await Promise.all([
    StudentProfile.find({ studentId: pattern }).select('user').lean(),
    Course.find({ code: pattern }).select('_id').lean(),
    User.find({ role: 'student', email: pattern }).select('_id').lean(),
    User.find({ role: 'advisor', $or: [{ fullName: pattern }, { email: pattern }] }).select('_id').lean(),
  ]);
  return { $or: [
    { student: { $in: profiles.map((profile) => profile.user) } },
    { course: { $in: courses.map((course) => course._id) } },
    { student: { $in: students.map((student) => student._id) } },
    { requestedBy: { $in: advisors.map((advisor) => advisor._id) } },
  ] };
}

async function studentIdsFor(requests) {
  const ids = requests.map((request) => request.student?._id).filter(Boolean);
  if (!ids.length) return new Map();
  const profiles = await StudentProfile.find({ user: { $in: ids } }).select('user studentId').lean();
  return new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
}

async function filterAdvisors() {
  const ids = await MandatoryCourseRemovalRequest.distinct('requestedBy');
  if (!ids.length) return [];
  const advisors = await User.find({ _id: { $in: ids } }).select('fullName email').sort({ fullName: 1, email: 1 }).lean();
  return advisors.map((advisor) => ({ id: String(advisor._id), fullName: advisor.fullName, email: advisor.email }));
}

// Status is derived from the decision: no decision yet means pending.
function present(request, studentIds) {
  return {
    id: String(request._id),
    student: { userId: String(request.student?._id ?? request.student), fullName: request.student?.fullName ?? 'Unknown student',
      studentId: studentIds.get(String(request.student?._id)) ?? '', email: request.student?.email ?? '' },
    course: { code: request.course?.code ?? 'Removed course', name: request.course?.name ?? '' },
    term: request.term ? { academicYear: request.term.academicYear, season: request.term.season } : null,
    advisor: request.requestedBy ? { fullName: request.requestedBy.fullName, email: request.requestedBy.email } : null,
    reasonCategory: request.reasonCategory,
    reasonType: request.reasonType ?? null,
    status: request.decision ?? 'pending',
    submittedAt: request.createdAt,
  };
}

// #65–#67: search and filter before counting and paging, newest first.
export async function listRemovalRequests({ search = '', page = 1, advisor, status, from, to }, actor) {
  requireCoordinator(actor);
  const query = { ...filterQuery({ advisor, status, from, to }), ...await matchEveryWord(search, searchCondition) };
  const [total, requests, advisors] = await Promise.all([
    MandatoryCourseRemovalRequest.countDocuments(query),
    MandatoryCourseRemovalRequest.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
      .populate(REQUEST_POPULATE).lean(),
    filterAdvisors(),
  ]);
  const studentIds = await studentIdsFor(requests);
  return { items: requests.map((request) => present(request, studentIds)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    options: { advisors } };
}

// #68: read the original submission and any decision independently of the student's current term.
export async function getRemovalRequestDetails(id, actor) {
  requireCoordinator(actor);
  const request = await MandatoryCourseRemovalRequest.findById(id).populate([
    ...REQUEST_POPULATE,
    { path: 'conflictingCourse', select: 'code name' },
    { path: 'decidedBy', select: 'fullName' },
  ]).lean();
  if (!request) throw new NotFoundError('This removal request could not be found. Return to the results and try again.');
  const studentIds = await studentIdsFor([request]);
  const { conflictingCourse } = request;
  return {
    ...present(request, studentIds),
    reason: request.reason,
    conflictingCourse: conflictingCourse ? { code: conflictingCourse.code, name: conflictingCourse.name } : null,
    decisionNote: request.decisionNote ?? null,
    decidedBy: request.decidedBy?.fullName ?? null,
    decidedAt: request.decidedAt ?? null,
  };
}
