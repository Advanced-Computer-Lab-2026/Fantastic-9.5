// Advising-student slot-change requests for staff: the list (#43), its search (#44), its filters (#45) and a selected
// request's details (#46). An Advisor sees requests of the students currently assigned to them and
// a Coordinator sees all of them (same rule as slotChange.service.js). Deciding a request (#48) and
// comparing alternatives (#47) stay in slotChange.service.js.
import mongoose from 'mongoose';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { SLOT_CHANGE_STATUSES } from '../constants/academicRules.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { startOfCampusDay } from '../utils/campusDate.js';
import { matchEveryWord } from '../utils/search.js';

const PAGE_SIZE = 20;

function requireStaff(actor) {
  if (!['advisor', 'coordinator'].includes(actor?.role)) throw new ForbiddenError('Only Advisors and Coordinators can view slot-change requests.');
}

// Query that limits requests to what the actor may see.
async function scopeOf(actor) {
  if (actor.role === 'coordinator') return {};
  const students = await StudentProfile.find({ studentType: 'advising', currentAdvisor: actor.id }).select('user').lean();
  return { student: { $in: students.map((profile) => profile.user) } };
}

// #45 request status, Advisor, course and submission date range (inclusive campus days).
async function filterQuery({ status, advisor, course, from, to }) {
  const query = {};
  if (status) {
    if (!SLOT_CHANGE_STATUSES.includes(status)) throw new BadRequestError('That request status is not valid.');
    query.status = status;
  }
  if (advisor) query.advisor = advisor;
  if (course) {
    const offerings = await CourseOffering.find({ course }).select('_id').lean();
    query.offering = { $in: offerings.map((offering) => offering._id) };
  }
  if (from || to) {
    const start = from ? startOfCampusDay(from) : null;
    const end = to ? startOfCampusDay(to, 1) : null;
    if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) throw new BadRequestError('The submission date range is not valid.');
    if (start && end && start >= end) throw new BadRequestError('The start date must not be after the end date.');
    query.createdAt = { ...(start && { $gte: start }), ...(end && { $lt: end }) };
  }
  return query;
}

// #44 one search word matches the student's ID, the student's name or the course code.
async function searchCondition(pattern) {
  const [profiles, students, courses] = await Promise.all([
    StudentProfile.find({ studentId: pattern }).select('user').lean(),
    User.find({ role: 'student', fullName: pattern }).select('_id').lean(),
    Course.find({ code: pattern }).select('_id').lean(),
  ]);
  const offerings = courses.length ? await CourseOffering.find({ course: { $in: courses.map((course) => course._id) } }).select('_id').lean() : [];
  return { $or: [
    { student: { $in: [...profiles.map((profile) => profile.user), ...students.map((student) => student._id)] } },
    { offering: { $in: offerings.map((offering) => offering._id) } },
  ] };
}

const REQUEST_POPULATE = [
  { path: 'student', select: 'fullName email' },
  { path: 'advisor', select: 'fullName email' },
  { path: 'respondedBy', select: 'fullName email role' },
  { path: 'offering', select: 'course slots', populate: { path: 'course', select: 'code name' } },
];

export function groupOf(offering, slotId) {
  const slot = offering?.slots?.find((item) => String(item._id) === String(slotId));
  return slot ? { id: String(slot._id), groupNumber: slot.groupNumber, sessions: slot.sessions } : null;
}

function present(request, studentIds) {
  const { offering } = request;
  return {
    id: String(request._id),
    student: { userId: String(request.student?._id ?? request.student), fullName: request.student?.fullName ?? 'Unknown student',
      email: request.student?.email ?? '', studentId: studentIds.get(String(request.student?._id)) ?? '' },
    course: { id: offering?.course ? String(offering.course._id) : '', code: offering?.course?.code ?? 'Removed course', name: offering?.course?.name ?? '' },
    slotType: request.slotType,
    currentGroup: groupOf(offering, request.currentSlot),
    advisor: request.advisor ? { id: String(request.advisor._id), fullName: request.advisor.fullName, email: request.advisor.email } : null,
    status: request.status,
    submittedAt: request.createdAt,
  };
}

async function studentIdsFor(requests) {
  const ids = requests.map((request) => request.student?._id).filter(Boolean);
  const profiles = await StudentProfile.find({ user: { $in: ids } }).select('user studentId').lean();
  return new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
}

// Advisors and courses that appear in the requests the actor may see, for the filter drop-downs.
async function filterOptions(scope) {
  const [advisorIds, offeringIds] = await Promise.all([
    SlotChangeRequest.distinct('advisor', { ...scope, advisor: { $ne: null } }),
    SlotChangeRequest.distinct('offering', scope),
  ]);
  const [advisors, offerings] = await Promise.all([
    User.find({ _id: { $in: advisorIds } }).select('fullName').sort({ fullName: 1 }).lean(),
    CourseOffering.find({ _id: { $in: offeringIds } }).select('course').populate('course', 'code name').lean(),
  ]);
  const courses = new Map();
  for (const offering of offerings) if (offering.course) courses.set(String(offering.course._id), { id: String(offering.course._id), code: offering.course.code, name: offering.course.name });
  return {
    advisors: advisors.map((advisor) => ({ id: String(advisor._id), fullName: advisor.fullName })),
    courses: [...courses.values()].sort((a, b) => a.code.localeCompare(b.code)),
    statuses: SLOT_CHANGE_STATUSES,
  };
}

// #43 / #44 / #45: one page of requests, newest first, with the filter options.
export async function listRequests(filters, actor) {
  requireStaff(actor);
  const scope = await scopeOf(actor);
  const [conditions, search] = await Promise.all([filterQuery(filters), matchEveryWord(filters.search, searchCondition)]);
  const query = { ...scope, ...conditions, ...search };
  const page = filters.page ?? 1;
  const [total, requests, options] = await Promise.all([
    SlotChangeRequest.countDocuments(query),
    SlotChangeRequest.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate(REQUEST_POPULATE).lean(),
    filterOptions(scope),
  ]);
  const studentIds = await studentIdsFor(requests);
  return { items: requests.map((request) => present(request, studentIds)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), options };
}

// #46: everything about one request the actor may see.
export async function getRequestDetails(id, actor) {
  requireStaff(actor);
  if (!mongoose.isValidObjectId(id)) throw new BadRequestError('Choose a valid slot-change request.');
  const request = await SlotChangeRequest.findById(id).populate(REQUEST_POPULATE).lean();
  if (!request) throw new NotFoundError('This slot-change request could not be found. Return to the list and try again.');
  if (actor.role === 'advisor') {
    const assigned = await StudentProfile.exists({ user: request.student?._id, studentType: 'advising', currentAdvisor: actor.id });
    if (!assigned) throw new ForbiddenError('You can only open requests from students assigned to you.');
  }
  const studentIds = await studentIdsFor([request]);
  return {
    ...present(request, studentIds),
    preferenceNote: request.preferenceNote ?? '',
    replacementGroup: groupOf(request.offering, request.replacementSlot),
    responseNote: request.responseNote ?? '',
    respondedBy: request.respondedBy ? { fullName: request.respondedBy.fullName, email: request.respondedBy.email, role: request.respondedBy.role } : null,
    respondedAt: request.respondedAt ?? null,
    canReview: request.status === 'pending',
  };
}
