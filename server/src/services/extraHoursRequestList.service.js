import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { ForbiddenError } from '../utils/errors.js';
import { searchPatterns } from '../utils/search.js';
import { presentExtraHoursRequests } from './extraHours.service.js';

const PAGE_SIZE = 20;
const populate = [
  { path: 'student', select: 'fullName' },
  { path: 'requestedBy', select: 'fullName' },
  { path: 'term', select: 'academicYear season' },
  { path: 'items.course', select: 'code name' },
];

export async function listExtraHoursRequests({ search, page }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can search extra-hours requests.');

  const patterns = searchPatterns(search);
  const matchingProfiles = patterns.length
    ? await StudentProfile.find({ $and: patterns.map((pattern) => ({ studentId: pattern })) }).select('user studentId').lean()
    : null;
  if (matchingProfiles?.length === 0) return { items: [], total: 0, page: 1, pages: 1 };

  const filter = matchingProfiles ? { student: { $in: matchingProfiles.map(({ user }) => user) } } : {};
  const total = await ExtraHoursRequest.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const requests = await ExtraHoursRequest.find(filter).sort({ createdAt: -1, _id: -1 })
    .skip((currentPage - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate(populate).lean();
  const profiles = matchingProfiles ?? (requests.length ? await StudentProfile
    .find({ user: { $in: requests.map(({ student }) => student?._id).filter(Boolean) } }).select('user studentId').lean() : []);
  const studentIds = new Map(profiles.map(({ user, studentId }) => [String(user), studentId]));
  const items = (await presentExtraHoursRequests(requests)).map((request) => ({
    id: request.id,
    student: {
      fullName: request.student?.fullName ?? 'Unknown student',
      studentId: studentIds.get(String(request.student?._id)) ?? '',
    },
    advisor: request.requestedBy?.fullName ?? 'Unknown Advisor',
    term: request.term,
    courses: request.items.map(({ code }) => code),
    totalHours: request.totalHours,
    totalAmount: request.totalAmount,
    status: request.derivedStatus,
    submittedAt: request.createdAt,
  }));
  return { items, total, page: currentPage, pages };
}
