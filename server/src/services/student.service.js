// TODO: student service (models: StudentProfile, AdvisorAssignment, CourseRecord)
// Requirements: #6-#9 list/search/filter/open students (coordinator, admin), #50-#53 list/search/filter/open advising students (advisor), #14 assign or reassign an advisor, #15 view my advisor, #54 academic history, #55-#56 transcript by academic year and PDF, #61 mandatory-course candidates.
// All business logic and database access for this feature lives here. Never touch
// req/res. Throw errors from utils/errors.js; the central error handler formats them.
import mongoose from 'mongoose';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { AdvisorAssignment } from '../models/AdvisorAssignment.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

const profileFields = 'studentId studentType faculty major currentSemester studyGroup academicStanding gpa advisingReason currentAdvisor enrollmentStatus createdAt updatedAt';
const userFields = 'fullName email isActive createdAt updatedAt';

function latestDate(...dates) {
	return dates.filter(Boolean).reduce((latest, value) => {
		const date = new Date(value);
		return !latest || date > latest ? date : latest;
	}, null);
}

function toStudentRow(profile, schedule) {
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
		&& (!filters.workflowStatus || row.workflowStatus === filters.workflowStatus)
		&& (!filters.blockingStep || row.blockingStep === filters.blockingStep)
		&& (!filters.accountStatus || (row.isActive ? 'active' : 'inactive') === filters.accountStatus);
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

export async function listStudents(filters = {}) {
	const [term, profiles] = await Promise.all([
		findCurrentTerm(),
		StudentProfile.find()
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
	const allStudents = validProfiles
		.map((profile) => toStudentRow(profile, schedulesByStudent.get(String(profile.user._id))))
		.sort((left, right) => left.fullName.localeCompare(right.fullName));
	const advisors = new Map();
	for (const student of allStudents) {
		if (student.assignedAdvisor) advisors.set(student.assignedAdvisor.id, student.assignedAdvisor);
	}
	const students = allStudents.filter((row) => matchesSearch(row, filters.search) && matchesFilters(row, filters));

	return {
		students,
		filterOptions: {
			advisors: [...advisors.values()].sort((left, right) => left.fullName.localeCompare(right.fullName)),
			workflowStatuses: [...new Set(allStudents.map((student) => student.workflowStatus))].sort(),
			blockingSteps: [...new Set(allStudents.map((student) => student.blockingStep))].sort(),
			majors: [...new Set(allStudents.map((student) => student.major))].sort(),
			semesters: [...new Set(allStudents.map((student) => student.currentSemester))].sort((a, b) => a - b),
		},
		currentTerm: term ? {
			id: String(term._id),
			academicYear: term.academicYear,
			season: term.season,
		} : null,
	};
}

export async function getStudentDetails(userId) {
	if (!mongoose.isValidObjectId(userId)) throw new BadRequestError('Student ID is not valid.');
	const user = await User.findOne({ _id: userId, role: 'student' }).select(userFields).lean();
	if (!user) throw new NotFoundError('We could not find that student.');

	const { row, term, schedule } = await findStudentRow(userId);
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
	const allStudents = validProfiles
		.map((profile) => toStudentRow(profile, schedulesByStudent.get(String(profile.user._id))))
		.sort((left, right) => left.fullName.localeCompare(right.fullName));
	const advisors = new Map();
	for (const student of allStudents) {
		if (student.assignedAdvisor) advisors.set(student.assignedAdvisor.id, student.assignedAdvisor);
	}
	const students = allStudents.filter((row) => matchesSearch(row, filters.search) && matchesFilters(row, filters)
		&& (!filters.advisingReason || row.advisingReason === filters.advisingReason));

	return {
		students,
		filterOptions: {
			advisors: [...advisors.values()].sort((left, right) => left.fullName.localeCompare(right.fullName)),
			workflowStatuses: [...new Set(allStudents.map((student) => student.workflowStatus))].sort(),
			blockingSteps: [...new Set(allStudents.map((student) => student.blockingStep))].sort(),
			majors: [...new Set(allStudents.map((student) => student.major))].sort(),
			advisingReasons: [...new Set(allStudents.map((student) => student.advisingReason).filter(Boolean))].sort(),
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

	const records = await CourseRecord.find({ student: userId })
		.populate({ path: 'course', select: 'code name creditHours' })
		.lean();

	const byCourse = new Map();
	for (const record of records) {
		if (!record.course) continue;
		const key = String(record.course._id);
		if (!byCourse.has(key)) byCourse.set(key, { course: record.course, records: [] });
		byCourse.get(key).records.push(record);
	}

	// A course is mandatory if it has any failed/unattended record and no passed record.
	// Sprint 2 will add approved-removal filtering; for now all qualify.
	const mandatoryCourses = [];
	for (const { course, records: courseRecords } of byCourse.values()) {
		const hasPassed = courseRecords.some((r) => r.status === 'passed');
		const hasFailedOrUnattended = courseRecords.some((r) => r.status === 'failed' || r.status === 'unattended');
		if (hasFailedOrUnattended && !hasPassed) {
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
