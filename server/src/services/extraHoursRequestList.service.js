import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { searchPatterns } from '../utils/search.js';
import { deriveRequestStatus, loadExtraHoursSettlementRecords, presentExtraHoursRequests } from './extraHours.service.js';

const PAGE_SIZE = 20;
const populate = [
  { path: 'student', select: 'fullName' },
  { path: 'requestedBy', select: 'fullName email' },
  { path: 'decidedBy', select: 'fullName' },
  { path: 'term', select: 'academicYear season' },
  { path: 'items.course', select: 'code name' },
];

async function filterAdvisors() {
  const ids = await ExtraHoursRequest.distinct('requestedBy');
  if (!ids.length) return [];
  const advisors = await User.find({ _id: { $in: ids } }).select('fullName email').sort({ fullName: 1, email: 1 }).lean();
  return advisors.map(({ _id, fullName, email }) => ({ id: String(_id), fullName, email }));
}

async function matchSettlementStatus(filter, status) {
  const candidates = await ExtraHoursRequest.find({ ...filter, decision: 'approved' })
    .select('decision cancelledAt withdrawnAt').sort({ createdAt: -1, _id: -1 }).lean();
  if (!candidates.length) return { ids: [] };

  const records = await loadExtraHoursSettlementRecords(candidates.map(({ _id }) => _id));
  const { paymentByReq, chargeByReq, reversalByReq } = records;
  const ids = candidates.filter((request) => {
    const id = String(request._id);
    return deriveRequestStatus(request, paymentByReq.get(id), chargeByReq.get(id), reversalByReq.get(id)) === status;
  }).map(({ _id }) => _id);
  return { ids, records };
}

// One request as the directory shows it (list rows and the details page share this shape).
function toDirectoryItem(request, studentIds) {
  return {
    id: request.id,
    student: {
      fullName: request.student?.fullName ?? 'Unknown student',
      studentId: studentIds.get(String(request.student?._id)) ?? '',
    },
    advisor: request.requestedBy?.fullName ?? 'Unknown Advisor',
    advisorEmail: request.requestedBy?.email ?? null,
    term: request.term,
    courses: request.items.map(({ code }) => code),
    totalHours: request.totalHours,
    totalAmount: request.totalAmount,
    status: request.derivedStatus,
    submittedAt: request.createdAt,
    eligibility: request.eligibility ?? null,
    items: request.items,
    decision: request.decision ?? (request.withdrawnAt ? 'withdrawn' : 'pending'),
    decisionNote: request.decisionNote ?? null,
    decidedBy: request.decidedBy?.fullName ?? null,
    decidedAt: request.decidedAt ?? null,
    settlementOption: request.settlementOption ?? null,
    settlementStatus: request.decision === 'approved' ? request.derivedStatus : null,
  };
}

export async function listExtraHoursRequests({ search = '', page = 1, advisor, decision, settlementOption, settlementStatus }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can view extra-hours requests.');

  const patterns = searchPatterns(search);
  const [matchingProfiles, advisors] = await Promise.all([
    patterns.length
      ? StudentProfile.find({ $and: patterns.map((pattern) => ({ studentId: pattern })) }).select('user studentId').lean()
      : null,
    filterAdvisors(),
  ]);
  const options = { advisors };
  if (matchingProfiles?.length === 0) return { items: [], total: 0, page: 1, pages: 1, options };

  const filter = matchingProfiles ? { student: { $in: matchingProfiles.map(({ user }) => user) } } : {};
  if (advisor) filter.requestedBy = advisor;
  if (decision === 'pending' || decision === 'withdrawn') {
    filter.decision = null;
    filter.withdrawnAt = decision === 'withdrawn' ? { $ne: null } : null;
  } else if (decision) {
    filter.decision = decision;
  }
  if (settlementOption) filter.settlementOption = settlementOption === 'unchosen' ? null : settlementOption;

  // Apply the same derived status as request history before counting or taking a page.
  // Only approved requests have a settlement status.
  const matched = settlementStatus
    ? (decision && decision !== 'approved' ? { ids: [] } : await matchSettlementStatus(filter, settlementStatus))
    : null;
  const total = matched?.ids.length ?? await ExtraHoursRequest.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageQuery = matched ? { _id: { $in: matched.ids.slice(start, start + PAGE_SIZE) } } : filter;
  const requests = total ? await presentExtraHoursRequests(
    await ExtraHoursRequest.find(pageQuery).sort({ createdAt: -1, _id: -1 })
      .skip(matched ? 0 : start).limit(PAGE_SIZE).populate(populate).lean(), matched?.records,
  ) : [];
  const profiles = matchingProfiles ?? (requests.length ? await StudentProfile
    .find({ user: { $in: requests.map(({ student }) => student?._id).filter(Boolean) } }).select('user studentId').lean() : []);
  const studentIds = new Map(profiles.map(({ user, studentId }) => [String(user), studentId]));
  const items = requests.map((request) => toDirectoryItem(request, studentIds));
  return { items, total, page: currentPage, pages, options };
}

// One request's details by id, for the Coordinator's details page (#86) when opened from a link.
export async function getExtraHoursRequest(requestId, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can view extra-hours requests.');
  const found = await ExtraHoursRequest.findById(requestId).populate(populate).lean();
  if (!found) throw new NotFoundError('This extra-hours request could not be found. Return to the results and try again.');
  const [request] = await presentExtraHoursRequests([found]);
  const profile = request.student?._id
    ? await StudentProfile.findOne({ user: request.student._id }).select('user studentId').lean() : null;
  const studentIds = new Map(profile ? [[String(profile.user), profile.studentId]] : []);
  return { request: toDirectoryItem(request, studentIds) };
}
