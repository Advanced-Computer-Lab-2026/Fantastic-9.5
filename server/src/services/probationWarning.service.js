// #118: an advising student who remains on probation for two consecutive semesters
// receives a warning email. This evaluation is manual, so a Coordinator or
// Administrator runs the evaluation once per term through the students API; the
// evaluated semester comes from the shared findCurrentTerm() rule. Two consecutive
// semesters are confirmed through the ProbationSemester register: the immediately
// preceding term has a record, the current one is being written now. The warning for
// a pair is processed exactly once — when the current term's register record is
// first created — so reruns never send duplicates, and leaving probation leaves a
// gap in the register that resets the consecutive count. Delivery is best effort
// like advisor notifications (#13): a failure is reported, never thrown.
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { ProbationSemester } from '../models/ProbationSemester.js';
import { EMAIL_DOMAINS } from '../constants/academicRules.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { createNotification } from './notification.service.js';
import { sendEmail } from './email.service.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

export function semesterLabel(term) {
	return `${term.academicYear} ${term.season}`;
}

function termSummary(term) {
	if (!term) return null;
	return { id: String(term._id), academicYear: term.academicYear, season: term.season };
}

// Only advising students on probation with an active account (with an active
// enrollment) and a valid GUC student email enter the evaluation. Deactivated
// accounts disappear through the populate match; inactive enrollments and
// unusable addresses are dropped here — the evaluation never fails for one student.
async function loadProbationStudents() {
	const profiles = await StudentProfile.find({ studentType: 'advising', academicStanding: 'probation' })
		.populate({ path: 'user', match: { role: 'student', isActive: true }, select: 'fullName email' })
		.select('studentId user enrollmentStatus')
		.lean();
	const students = [];
	for (const profile of profiles) {
		if (!profile?.user) continue;
		if (profile.enrollmentStatus !== 'active') continue;
		if (!profile.user.email?.endsWith(EMAIL_DOMAINS.student)) continue;
		students.push({
			userId: String(profile.user._id),
			studentId: profile.studentId,
			fullName: profile.user.fullName,
			email: profile.user.email,
		});
	}
	return students;
}

function warningMessage(student, previousTerm, term) {
	const semesters = `${semesterLabel(previousTerm)} and ${semesterLabel(term)}`;
	const title = `GUC advising system: probation warning for ${semesters}`;
	const text = `Dear ${student.fullName},\n\n`
		+ `You have remained on academic probation for two consecutive semesters: ${semesters}.\n\n`
		+ 'If you do not leave probation in the following semester, you may be exposed to termination '
		+ 'from the university.\n\n'
		+ 'Please contact your advisor as soon as possible to discuss your study plan '
		+ 'and how to return to good academic standing.';
	return { title, text };
}

// The warning appears in the in-app inbox (#5) and is also emailed to the student's
// login address over SMTP. Both are attempted independently; either failing reports
// "failed" without throwing, so the evaluation carries on with the next student.
async function deliverWarning(student, previousTerm, term) {
	const { title, text } = warningMessage(student, previousTerm, term);
	const results = await Promise.allSettled([
		createNotification({ recipient: student.userId, title, message: text }),
		sendEmail({ to: student.email, subject: title, text }),
	]);
	return results.every((result) => result.status === 'fulfilled') ? 'sent' : 'failed';
}

const ALREADY_EVALUATED = 'already evaluated for this semester';

// Manual run by staff (a safe repeat of the automatic one: the register keeps it idempotent).
export async function runProbationWarningEvaluation(actor) {
	if (actor?.role !== 'coordinator' && actor?.role !== 'admin') {
		throw new ForbiddenError('Only Coordinators and Administrators can run the probation warning evaluation.');
	}
	return evaluateProbationWarnings();
}

// Also called by the scheduled worker, which has no signed-in user.
export async function evaluateProbationWarnings() {
	const term = await findCurrentTerm();
	if (!term) {
		throw new NotFoundError('No academic term exists yet. Ask an administrator to create terms first.');
	}
	const previousTerm = await AcademicTerm.findOne({ termStartDate: { $lt: term.termStartDate } })
		.sort({ termStartDate: -1 })
		.lean();

	const students = await loadProbationStudents();
	const warned = [];
	const skipped = [];

	for (const student of students) {
		// The register guard keeps the evaluation idempotent: a record for this
		// (student, term) pair means the warning was handled in an earlier run or
		// by a concurrent run, so no second email is sent.
		const existing = await ProbationSemester.findOne({ student: student.userId, term: term._id }).lean();
		if (existing) {
			skipped.push({ studentId: student.studentId, email: student.email, reason: ALREADY_EVALUATED });
			continue;
		}
		const previousRecord = previousTerm == null ? null
			: await ProbationSemester.findOne({ student: student.userId, term: previousTerm._id }).lean();

		let record;
		try {
			record = await ProbationSemester.create({ student: student.userId, term: term._id, warnedAt: null });
		} catch (error) {
			if (error.code === 11000) {
				skipped.push({ studentId: student.studentId, email: student.email, reason: ALREADY_EVALUATED });
				continue;
			}
			throw error;
		}

		if (previousRecord == null) {
			skipped.push({
				studentId: student.studentId, email: student.email,
				reason: 'the previous semester was not on probation; the pair is not complete yet',
			});
			continue;
		}
		if (previousRecord.warnedAt != null) {
			skipped.push({ studentId: student.studentId, email: student.email, reason: 'already warned during this probation period' });
			continue;
		}

		await ProbationSemester.updateOne({ _id: record._id }, { $set: { warnedAt: new Date() } });
		const emailStatus = await deliverWarning(student, previousTerm, term);
		warned.push({
			studentId: student.studentId,
			email: student.email,
			semesters: [semesterLabel(previousTerm), semesterLabel(term)],
			emailStatus,
		});
	}

	return {
		term: termSummary(term),
		previousTerm: termSummary(previousTerm),
		evaluated: students.length,
		warned,
		skipped,
	};
}
