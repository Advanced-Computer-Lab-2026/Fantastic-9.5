// Coordinator directory of mandatory-course removal requests: the list (#65) and its search (#66) by
// student ID, course code or the requesting Advisor's name or GUC email. Filters (#67) and opening one
// request (#68) extend this service. Requesting and deciding a removal stay in mandatoryRemoval.service.js.
import { Course } from '../models/Course.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { ForbiddenError } from '../utils/errors.js';
import { matchEveryWord } from '../utils/search.js';

const PAGE_SIZE = 20;

const REQUEST_POPULATE = [
  { path: 'student', select: 'fullName email' },
  { path: 'course', select: 'code name' },
  { path: 'term', select: 'academicYear season' },
  { path: 'requestedBy', select: 'fullName email' },
];

// #66 one search word matches the student's ID, the course code, or the Advisor's name or GUC email.
async function searchCondition(pattern) {
  const [profiles, courses, advisors] = await Promise.all([
    StudentProfile.find({ studentId: pattern }).select('user').lean(),
    Course.find({ code: pattern }).select('_id').lean(),
    User.find({ role: 'advisor', $or: [{ fullName: pattern }, { email: pattern }] }).select('_id').lean(),
  ]);
  return { $or: [
    { student: { $in: profiles.map((profile) => profile.user) } },
    { course: { $in: courses.map((course) => course._id) } },
    { requestedBy: { $in: advisors.map((advisor) => advisor._id) } },
  ] };
}

async function studentIdsFor(requests) {
  const ids = requests.map((request) => request.student?._id).filter(Boolean);
  const profiles = await StudentProfile.find({ user: { $in: ids } }).select('user studentId').lean();
  return new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
}

// Status is derived from the decision: no decision yet means pending.
function present(request, studentIds) {
  return {
    id: String(request._id),
    student: { userId: String(request.student?._id ?? request.student), fullName: request.student?.fullName ?? 'Unknown student',
      studentId: studentIds.get(String(request.student?._id)) ?? '' },
    course: { code: request.course?.code ?? 'Removed course', name: request.course?.name ?? '' },
    term: request.term ? { academicYear: request.term.academicYear, season: request.term.season } : null,
    advisor: request.requestedBy ? { fullName: request.requestedBy.fullName, email: request.requestedBy.email } : null,
    reasonType: request.reasonType ?? null,
    status: request.decision ?? 'pending',
    submittedAt: request.createdAt,
  };
}

// #65 / #66: one page of requests, newest first.
export async function listRemovalRequests({ search = '', page = 1 }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can view mandatory-course removal requests.');
  const query = (await matchEveryWord(search, searchCondition)) ?? {};
  const [total, requests] = await Promise.all([
    MandatoryCourseRemovalRequest.countDocuments(query),
    MandatoryCourseRemovalRequest.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
      .populate(REQUEST_POPULATE).lean(),
  ]);
  const studentIds = await studentIdsFor(requests);
  return { items: requests.map((request) => present(request, studentIds)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
