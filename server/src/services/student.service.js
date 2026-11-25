// TODO: student service (models: StudentProfile, AdvisorAssignment, CourseRecord)
// Requirements: #6-#9 list/search/filter/open students (coordinator, admin), #50-#53 list/search/filter/open advising students (advisor), #14 assign or reassign an advisor, #15 view my advisor, #54 academic history, #55-#56 transcript by academic year and PDF, #61 mandatory-course candidates.
// All business logic and database access for this feature lives here. Never touch
// req/res. Throw errors from utils/errors.js; the central error handler formats them.
import mongoose from 'mongoose';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { AdvisorAssignment } from '../models/AdvisorAssignment.js';
import { notifyAdvisorAssigned } from './advisorNotification.service.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { PENDING_REQUEST_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
export { getAcademicHistory, getTranscript } from './academicHistory.service.js';

const profileFields = 'studentId studentType faculty major currentSemester studyGroup academicStanding gpa advisingReason currentAdvisor enrollmentStatus createdAt updatedAt';
const userFields = 'fullName email isActive createdAt updatedAt';

function latestDate(...dates) {
	return dates.filter(Boolean).reduce((latest, value) => {
		const date = new Date(value);
		return !latest || date > latest ? date : latest;
	}, null);
}

// Sprint 2 attaches its request collections here: return, per student user id, the types of the
// requests still waiting for approval. Until those exist nobody has a pending request.
async function getPendingRequestTypes() {
	return new Map();
}

function toStudentRow(profile, schedule, pendingRequestTypes = []) {
	const user = profile.user;
	const advisor = profile.currentAdvisor;
	const workflow = getWorkflow(profile, schedule);

	return {
		userId: String(user._id),
		profileId: String(profile._id),
		fullName: user.fullName,
		email: user.email,
		isActive: user.isActive,
		studentId: profile.studentId,
		studentType: profile.studentType,
		faculty: profile.faculty,
		major: profile.major,
		currentSemester: profile.currentSemester,
		studyGroup: profile.studyGroup ?? null,
		academicStanding: profile.academicStanding,
		gpa: profile.gpa ?? null,
		advisingReason: profile.advisingReason ?? null,
		enrollmentStatus: profile.enrollmentStatus,
		profileCreatedAt: profile.createdAt,
		assignedAdvisor: advisor ? {
			id: String(advisor._id),
			fullName: advisor.fullName,
			email: advisor.email,
		} : null,
		workflowStatus: workflow.workflowStatus,
		blockingStep: workflow.blockingStep,
		pendingRequestTypes,
		lastUpdatedAt: latestDate(schedule?.updatedAt, profile.updatedAt, user.updatedAt),
		schedule: schedule ? {
			id: String(schedule._id),
			readyForReviewAt: schedule.readyForReviewAt,
			processedAt: schedule.processedAt,
			updatedAt: schedule.updatedAt,
		} : null,
	};
}

function matchesSearch(row, search) {
	if (!search) return true;
	const needle = search.toLocaleLowerCase();
	return [row.studentId, row.fullName, row.email].some((value) => value.toLocaleLowerCase().includes(needle));
}

function matchesFilters(row, filters) {
	return (!filters.studentType || row.studentType === filters.studentType)
		&& (!filters.assignedAdvisor || row.assignedAdvisor?.id === filters.assignedAdvisor)
		&& (!filters.major || row.major === filters.major)
		&& (!filters.currentSemester || row.currentSemester === filters.currentSemester)
		&& (!filters.academicStanding || row.academicStanding === filters.academicStanding)
		&& (!filters.advisingReason || row.advisingReason === filters.advisingReason)
		&& (!filters.pendingRequestType || row.pendingRequestTypes.includes(filters.pendingRequestType))
		&& (!filters.workflowStatus || row.workflowStatus === filters.workflowStatus)
		&& (!filters.blockingStep || row.blockingStep === filters.blockingStep)
		&& (!filters.accountStatus || (row.isActive ? 'active' : 'inactive') === filters.accountStatus);
}

// The "Assigned advisor" filter (#8, #52) lists every advisor who is still in the advising
// system, so an advisor can pick themselves ("My assigned students") or any colleague even
// before they have advisees. A removed advisor (#12) or a deactivated account is not offered:
// their students keep the current-advisor pointer and history, only the option goes away.
async function loadAdvisorFilterOptions() {
	const memberships = await AdvisorProfile.find({ removedAt: null })
		.select('user')
		.populate({ path: 'user', match: { role: 'advisor', isActive: true }, select: 'fullName email' })
		.lean();
	return memberships
		.filter((membership) => membership.user)
		.map(({ user }) => ({ id: String(user._id), fullName: user.fullName, email: user.email }))
		.sort((left, right) => left.fullName.localeCompare(right.fullName));
}

async function findStudentRow(userId) {
	const profile = await StudentProfile.findOne({ user: userId })
		.select(profileFields)
		.populate({ path: 'user', select: userFields })
		.populate({ path: 'currentAdvisor', select: 'fullName email' })
		.lean();
	if (!profile?.user) throw new NotFoundError('We could not find that student.');

	const term = await findCurrentTerm();
	const schedule = term
		? await Schedule.findOne({ student: userId, term: term._id }).lean()
		: null;

	return { row: toStudentRow(profile, schedule), term, schedule };
}

export async function listStudents(filters = {}, actor) {
	const [term, profiles] = await Promise.all([
		findCurrentTerm(),
		StudentProfile.find(actor?.role === 'advisor' ? { studentType: 'advising' } : {})
			.select(profileFields)
			.populate({ path: 'user', match: { role: 'student' }, select: userFields })
			.populate({ path: 'currentAdvisor', select: 'fullName email' })
			.lean(),
	]);

	const validProfiles = profiles.filter((profile) => profile.user);
	const schedules = term && validProfiles.length
		? await Schedule.find({
			student: { $in: validProfiles.map((profile) => profile.user._id) },
			term: term._id,
		}).lean()
		: [];
	const schedulesByStudent = new Map(schedules.map((schedule) => [String(schedule.student), schedule]));
	const pendingByStudent = await getPendingRequestTypes(validProfiles.map((profile) => profile.user._id));
	const allStudents = validProfiles
		.map((profile) => toStudentRow(profile, schedulesByStudent.get(String(profile.user._id)),
			pendingByStudent.get(String(profile.user._id))))
		.sort((left, right) => left.fullName.localeCompare(right.fullName));
	const advisorOptions = await loadAdvisorFilterOptions();
	const students = allStudents.filter((row) => matchesSearch(row, filters.search) && matchesFilters(row, filters));

	return {
		students,
		filterOptions: {
			advisors: advisorOptions,
			workflowStatuses: [...new Set(allStudents.map((student) => student.workflowStatus))].sort(),
			blockingSteps: [...new Set(allStudents.map((student) => student.blockingStep))].sort(),
			majors: [...new Set(allStudents.map((student) => student.major))].sort(),
			semesters: [...new Set(allStudents.map((student) => student.currentSemester))].sort((a, b) => a - b),
			advisingReasons: [...new Set(allStudents.map((student) => student.advisingReason).filter(Boolean))].sort(),
			pendingRequestTypes: PENDING_REQUEST_TYPES,
		},
		currentTerm: term ? {
			id: String(term._id),
			academicYear: term.academicYear,
			season: term.season,
		} : null,
	};
}

export async function getStudentDetails(userId, actor) {
	if (!mongoose.isValidObjectId(userId)) throw new BadRequestError('Student ID is not valid.');
	const user = await User.findOne({ _id: userId, role: 'student' }).select(userFields).lean();
	if (!user) throw new NotFoundError('We could not find that student.');

	const { row, term, schedule } = await findStudentRow(userId);
	if (actor?.role === 'advisor' && row.studentType !== 'advising') {
		throw new ForbiddenError('Advisors may view only advising students.');
	}
	const [scheduleDetails, advisorHistory, courseRecords] = await Promise.all([
		schedule
			? Schedule.findById(schedule._id)
				.populate({ path: 'term', select: 'academicYear season termStartDate termEndDate' })
				.populate({ path: 'template', select: 'major semester groupNumber' })
				.populate({ path: 'entries.offering', populate: { path: 'course', select: 'code name creditHours type' } })
				.lean()
			: null,
		AdvisorAssignment.find({ student: userId })
			.sort({ assignedAt: -1 })
			.populate({ path: 'advisor', select: 'fullName email' })
			.populate({ path: 'assignedBy', select: 'fullName email' })
			.lean(),
		CourseRecord.find({ student: userId })
			.sort({ academicYear: -1, sitting: 1 })
			.populate({ path: 'course', select: 'code name creditHours' })
			.lean(),
	]);

	return {
		...row,
		userCreatedAt: user.createdAt,
		currentTerm: term ? {
			id: String(term._id),
			academicYear: term.academicYear,
			season: term.season,
		} : null,
		scheduleDetails,
		advisorHistory,
		courseRecords,
	};
}

// #14: Only the current advisor pointer and retained assignment history change.
export async function assignAdvisor(studentId, { advisorId, expectedAdvisorId }, actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can assign advisors.');
  const outcome = await mongoose.connection.transaction(async (session) => {
    const student = await User.findOne({ _id: studentId, role: 'student' }).session(session).select('_id').lean();
    const profile = await StudentProfile.findOne({ user: studentId }).session(session).lean();
    if (!student || !profile) throw new NotFoundError('This student no longer exists. Return to the student directory.');
    if (profile.studentType !== 'advising') throw new BadRequestError('Advisors can only be assigned to advising students.');
    const currentAdvisorId = profile.currentAdvisor ? String(profile.currentAdvisor) : null;
    if (currentAdvisorId !== expectedAdvisorId) {
      throw new ConflictError('This student’s advisor changed. Refresh the student details before saving again.');
    }
    if (currentAdvisorId === advisorId) throw new ConflictError('This advisor is already assigned to the student. Choose another advisor.');

    const advisor = await User.findOne({ _id: advisorId, role: 'advisor' }).session(session)
      .select('fullName email isActive').lean();
    if (!advisor) throw new NotFoundError('This advisor account no longer exists. Refresh the available advisors.');
    if (!advisor.isActive) throw new ConflictError('This advisor account is deactivated. Choose an active advisor.');
    // The write also serializes assignment against concurrent membership removal.
    const membership = await AdvisorProfile.findOneAndUpdate({ user: advisorId, removedAt: null },
      { $inc: { __v: 1 } }, { session, new: true });
    if (!membership) throw new ConflictError('This advisor is no longer in the advising system. Refresh the available advisors.');

    const updated = await StudentProfile.updateOne({ _id: profile._id, studentType: 'advising', currentAdvisor: expectedAdvisorId },
      { $set: { currentAdvisor: advisorId }, $inc: { __v: 1 } }, { session, runValidators: true });
    if (updated.modifiedCount !== 1) {
      throw new ConflictError('This student’s advisor changed. Refresh the student details before saving again.');
    }
    const now = new Date();
    await AdvisorAssignment.updateMany({ student: studentId, endedAt: null }, { $set: { endedAt: now } }, { session });
    const [assignment] = await AdvisorAssignment.create([{ student: studentId, advisor: advisorId, assignedBy: actor.id, assignedAt: now }], { session });
    return { assignmentId: assignment?._id, result: { userId: studentId, assignedAdvisor: { id: String(advisor._id), fullName: advisor.fullName, email: advisor.email }, assignedAt: now } };
  });
  // #119 tell the newly assigned Advisor once the assignment has committed.
  await notifyAdvisorAssigned({ advisorId, studentId, assignmentId: outcome.assignmentId });
  return outcome.result;
}

export async function listAdvisingStudents(filters = {}) {
	const [term, profiles] = await Promise.all([
		findCurrentTerm(),
		StudentProfile.find({ studentType: 'advising' })
			.select(profileFields)
			.populate({ path: 'user', match: { role: 'student' }, select: userFields })
			.populate({ path: 'currentAdvisor', select: 'fullName email' })
			.lean(),
	]);

	const validProfiles = profiles.filter((profile) => profile.user);
	const schedules = term && validProfiles.length
		? await Schedule.find({
			student: { $in: validProfiles.map((profile) => profile.user._id) },
			term: term._id,
		}).lean()
		: [];
	const schedulesByStudent = new Map(schedules.map((schedule) => [String(schedule.student), schedule]));
	const pendingByStudent = await getPendingRequestTypes(validProfiles.map((profile) => profile.user._id));
	const allStudents = validProfiles
		.map((profile) => toStudentRow(profile, schedulesByStudent.get(String(profile.user._id)),
			pendingByStudent.get(String(profile.user._id))))
		.sort((left, right) => left.fullName.localeCompare(right.fullName));
	const advisorOptions = await loadAdvisorFilterOptions();
	const students = allStudents.filter((row) => matchesSearch(row, filters.search) && matchesFilters(row, filters));

	return {
		students,
		filterOptions: {
			advisors: advisorOptions,
			workflowStatuses: [...new Set(allStudents.map((student) => student.workflowStatus))].sort(),
			blockingSteps: [...new Set(allStudents.map((student) => student.blockingStep))].sort(),
			majors: [...new Set(allStudents.map((student) => student.major))].sort(),
			advisingReasons: [...new Set(allStudents.map((student) => student.advisingReason).filter(Boolean))].sort(),
			pendingRequestTypes: PENDING_REQUEST_TYPES,
		},
		currentTerm: term ? {
			id: String(term._id),
			academicYear: term.academicYear,
			season: term.season,
		} : null,
	};
}

export async function getAdvisingStudentDetails(userId) {
	const details = await getStudentDetails(userId);
	if (details.studentType !== 'advising') {
		throw new NotFoundError('This student is not an advising student.');
	}
	return details;
}

export async function getMandatoryCourses(userId) {
	if (!mongoose.isValidObjectId(userId)) throw new BadRequestError('Student ID is not valid.');
	const profile = await StudentProfile.findOne({ user: userId }).select('studentType').lean();
	if (!profile) throw new NotFoundError('We could not find that student.');
	if (profile.studentType !== 'advising') throw new NotFoundError('This student is not an advising student.');

	const [records, term] = await Promise.all([CourseRecord.find({ student: userId })
		.populate({ path: 'course', select: 'code name creditHours' })
		.lean(), findCurrentTerm()]);
	const approvedRemovals = term ? await MandatoryCourseRemovalRequest.find({ student: userId, term: term._id, decision: 'approved' }).select('course').lean() : [];
	const removedCourseIds = new Set(approvedRemovals.map((request) => String(request.course)));

	const byCourse = new Map();
	for (const record of records) {
		if (!record.course) continue;
		const key = String(record.course._id);
		if (!byCourse.has(key)) byCourse.set(key, { course: record.course, records: [] });
		byCourse.get(key).records.push(record);
	}

	// A course is mandatory if it has any failed/unattended record and no passed record.
	// An approved removal applies only in the selected term.
	const mandatoryCourses = [];
	for (const { course, records: courseRecords } of byCourse.values()) {
		const hasPassed = courseRecords.some((r) => r.status === 'passed');
		const hasFailedOrUnattended = courseRecords.some((r) => r.status === 'failed' || r.status === 'unattended');
		if (hasFailedOrUnattended && !hasPassed && !removedCourseIds.has(String(course._id))) {
			mandatoryCourses.push({
				courseId: String(course._id),
				code: course.code,
				name: course.name,
				creditHours: course.creditHours,
				records: courseRecords
					.filter((r) => r.status === 'failed' || r.status === 'unattended')
					.map((r) => ({
						academicYear: r.academicYear,
						sitting: r.sitting,
						status: r.status,
						grade: r.grade ?? null,
					})),
			});
		}
	}

	return { mandatoryCourses: mandatoryCourses.sort((a, b) => a.code.localeCompare(b.code)) };
}
