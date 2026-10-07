// Shared term selection and derived workflow for the directory and personal profile.
import { AcademicTerm } from '../models/AcademicTerm.js';
import { SCHEDULE_STATUSES } from '../constants/academicRules.js';

export async function findCurrentTerm() {
	const now = new Date();
	const current = await AcademicTerm.findOne({ termStartDate: { $lte: now }, termEndDate: { $gte: now } })
		.sort({ termStartDate: -1 })
		.lean();
	if (current) return current;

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
