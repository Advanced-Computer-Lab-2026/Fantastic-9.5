// Shared term selection and derived workflow for the directory and personal profile.
import { AcademicTerm } from '../models/AcademicTerm.js';
import { SCHEDULE_STATUSES } from '../constants/academicRules.js';

export async function findCurrentTerm({ currentOnly = false } = {}) {
	const now = new Date();
	const current = await AcademicTerm.findOne({ termStartDate: { $lte: now }, termEndDate: { $gte: now } })
		.sort({ termStartDate: -1 })
		.lean();
	if (current || currentOnly) return current;

	const upcoming = await AcademicTerm.findOne({ termStartDate: { $gt: now } })
		.sort({ termStartDate: 1 })
		.lean();
	if (upcoming) return upcoming;

	return AcademicTerm.findOne().sort({ termStartDate: -1 }).lean();
}

export function getWorkflow(profile, schedule) {
	if (!schedule || (profile.studentType === 'normal' && !schedule.processedAt)) {
		return {
			workflowStatus: SCHEDULE_STATUSES.notStarted,
			blockingStep: profile.studentType === 'advising' ? 'Advisor schedule creation' : 'Schedule assignment',
		};
	}

	if (profile.studentType === 'normal') {
		return { workflowStatus: SCHEDULE_STATUSES.assigned, blockingStep: 'No blocking step' };
	}
	if (schedule.processedAt) return { workflowStatus: SCHEDULE_STATUSES.processed, blockingStep: 'Complete' };
	if (schedule.readyForReviewAt) {
		return { workflowStatus: SCHEDULE_STATUSES.readyForReview, blockingStep: 'Student review' };
	}
	return { workflowStatus: SCHEDULE_STATUSES.draft, blockingStep: 'Advisor review' };
}

export function deriveStatus(profile, schedule, { swap, pending, paymentChoice, deferred, settled, reopened }) {
  const workflow = getWorkflow(profile, schedule);
  if (profile.studentType === 'normal') {
    if (swap?.status === 'open') return { workflowStatus: 'Swap Request Open', blockingStep: 'Matching swap partner' };
    if (swap?.status === 'completed') return { workflowStatus: 'Swap Completed', blockingStep: 'No blocking step' };
    if (swap?.status === 'expired') return { workflowStatus: 'Swap Expired', blockingStep: 'No blocking step' };
    return workflow;
  }
  if (schedule?.processedAt) return workflow;
  const slot = pending.find((p) => p.type === 'slotChange');
  if (slot) return { workflowStatus: 'Change Request Pending', blockingStep: 'Slot-change decision' };
  const other = pending[0];
  if (other) return { workflowStatus: 'Pending Approval', blockingStep: `${other.label} decision` };
  if (paymentChoice) return { workflowStatus: 'Awaiting Payment Choice', blockingStep: 'Student payment choice' };
  if (deferred) return { workflowStatus: 'Deferred to Next Installment', blockingStep: 'Settlement confirmed' };
  if (settled && schedule?.readyForReviewAt) return { workflowStatus: 'Ready to Process', blockingStep: 'Schedule processing' };
  if (reopened && schedule && !schedule.readyForReviewAt) return { workflowStatus: 'Reopened', blockingStep: 'Advisor review' };
  return workflow;
}
