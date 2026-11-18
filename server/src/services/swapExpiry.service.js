// #38: an open whole-schedule swap request that was never completed or withdrawn becomes
// Expired once its term's swap deadline has passed (#35 blocks submission, #37 completion and
// #39 withdrawal after the deadline, so nothing else can change it). Expiry is a system action:
// statusChangedBy stays null. The status-conditioned update never touches a request that was
// completed or withdrawn concurrently, and running it again changes nothing.
import { AcademicTerm } from '../models/AcademicTerm.js';
import { SwapRequest } from '../models/SwapRequest.js';

// Expire every open request whose term's deadline has passed; `student` limits it to one student.
export async function expireSwapRequests({ now = new Date(), student } = {}) {
  const terms = await AcademicTerm.find({ swapDeadline: { $lte: now } }).select('_id').lean();
  if (!terms.length) return { expired: 0 };
  const filter = { status: 'open', term: { $in: terms.map((term) => term._id) }, ...(student && { student }) };
  const result = await SwapRequest.updateMany(filter,
    { $set: { status: 'expired', statusChangedAt: now, statusChangedBy: null }, $inc: { __v: 1 } });
  return { expired: result.modifiedCount ?? 0 };
}
