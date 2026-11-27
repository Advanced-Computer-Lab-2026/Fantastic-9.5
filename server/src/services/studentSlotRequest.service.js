// #41/#42: all historical requests belong to the session student; withdrawal never edits a schedule.
import mongoose from 'mongoose';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { groupOf } from './slotChangeList.service.js';
import { notifySlotChange } from './advisorNotification.service.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

async function requireAdvisingStudent(actor) {
  if (actor.role !== 'student' || !await StudentProfile.exists({ user: actor.id, studentType: 'advising' })) {
    throw new ForbiddenError('Only advising students can view or withdraw their own slot-change requests.');
  }
}
export async function listOwn(page, actor) {
  await requireAdvisingStudent(actor);
  const scope = { student: actor.id };
  const total = await SlotChangeRequest.countDocuments(scope);
  const pages = Math.max(1, Math.ceil(total / 20));
  page = Math.min(page, pages);
  const requests = await SlotChangeRequest.find(scope).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20)
    .populate({ path: 'offering', select: 'course slots', populate: { path: 'course', select: 'code name' } })
    .populate('term', 'academicYear season').populate('respondedBy', 'fullName role').lean();
  return { page, pages, total, items: requests.map(r => ({
    id: String(r._id), status: r.status, slotType: r.slotType, submittedAt: r.createdAt,
    course: { code: r.offering?.course?.code ?? 'Removed course', name: r.offering?.course?.name ?? '' },
    term: r.term ? { academicYear: r.term.academicYear, season: r.term.season } : null,
    currentGroup: groupOf(r.offering, r.currentSlot), replacementGroup: groupOf(r.offering, r.replacementSlot),
    replacementSlotId: r.replacementSlot ? String(r.replacementSlot) : null,
    preferenceNote: r.preferenceNote ?? '', responseNote: r.responseNote ?? '',
    respondedAt: r.respondedAt ?? null,
    respondedBy: r.respondedBy ? { fullName: r.respondedBy.fullName, role: r.respondedBy.role } : null,
  })) };
}
// #119 the student's Advisor hears about the withdrawal; only this call's own transition notifies.
async function notifyWithdrawal(id, studentId) {
  if (mongoose.connection.readyState !== 1) return;
  const request = await SlotChangeRequest.findById(id).select('offering slotType').lean();
  await notifySlotChange({ requestId: id, studentId, offeringId: request?.offering, slotType: request?.slotType, event: 'withdrawn' });
}
export async function withdrawOwn(id, actor) {
  await requireAdvisingStudent(actor);
  const scope = { _id: id, student: actor.id };
  // The same pending predicate used by staff decisions means exactly one transition wins.
  const result = await SlotChangeRequest.updateOne({ ...scope, status: 'pending' }, { $set: { status: 'withdrawn' } }, { runValidators: true });
  if (!result.modifiedCount) {
    if (!await SlotChangeRequest.exists(scope)) throw new NotFoundError('This slot-change request is not available.');
    throw new ConflictError('This request is no longer pending. Refresh to see its latest status.');
  }
  // Withdrawal has committed; a notification lookup failure must not invite a retry.
  try {
    await notifyWithdrawal(id, actor.id);
  } catch (error) {
    console.error('Slot-change withdrawal notification failed:', error.message);
  }
  return { id, status: 'withdrawn' };
}
