// TODO: student controller (models: StudentProfile, AdvisorAssignment, CourseRecord)
// Requirements: #6-#9 list/search/filter/open students (coordinator, admin), #50-#53 list/search/filter/open advising students (advisor), #14 assign or reassign an advisor, #15 view my advisor, #54 academic history, #55-#56 transcript by academic year and PDF, #61 mandatory-course candidates.
// Each handler reads the request, calls student.service.js and sends { ok: true, data }.
// No business logic or Mongoose calls here; errors go to the central error handler.
import mongoose from 'mongoose';
import * as studentService from '../services/student.service.js';
import * as probationWarningService from '../services/probationWarning.service.js';
import * as advisingScheduleService from '../services/advisingSchedule.service.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';
import {
	ACADEMIC_STANDINGS,
	ADVISING_REASONS,
	MAJORS,
	MAX_SEMESTER,
	MIN_SEMESTER,
	PENDING_REQUEST_TYPES,
	STUDENT_TYPES,
	SCHEDULE_STATUSES,
} from '../constants/academicRules.js';

const workflowStatuses = [
	...Object.values(SCHEDULE_STATUSES),
	'Swap Request Open',
	'Swap Completed',
	'Swap Withdrawn',
	'Swap Expired',
	'Change Request Pending',
	'Pending Approval',
	'Awaiting Payment Choice',
	'Deferred to Next Installment',
	'Ready to Process',
	'Reopened',
];

const blockingSteps = [
	'Schedule assignment',
	'Advisor schedule creation',
	'Advisor review',
	'Student review',
	'Complete',
	'No blocking step',
];

function optionalString(value, label) {
	if (value === undefined || value === '') return undefined;
	if (typeof value !== 'string') throw new BadRequestError(`${label} must be a single text value.`);
	const trimmed = value.trim();
	if (trimmed.length > 120) throw new BadRequestError(`${label} must be 120 characters or fewer.`);
	return trimmed || undefined;
}

function optionalEnum(value, label, allowedValues) {
	const parsed = optionalString(value, label);
	if (parsed && !allowedValues.includes(parsed)) {
		throw new BadRequestError(`${label} is not a supported value.`);
	}
	return parsed;
}

export async function listStudents(req, res) {
	const filters = {
		search: optionalString(req.query.search, 'Search'),
		studentType: optionalEnum(req.query.studentType, 'Student type', STUDENT_TYPES),
		assignedAdvisor: optionalString(req.query.assignedAdvisor, 'Assigned advisor'),
		major: optionalEnum(req.query.major, 'Major', MAJORS),
		academicStanding: optionalEnum(req.query.academicStanding, 'Academic standing', ACADEMIC_STANDINGS),
		advisingReason: optionalEnum(req.query.advisingReason, 'Advising reason', ADVISING_REASONS),
		pendingRequestType: optionalEnum(req.query.pendingRequestType, 'Pending request type', PENDING_REQUEST_TYPES),
		workflowStatus: optionalEnum(req.query.workflowStatus, 'Workflow status', workflowStatuses),
		blockingStep: optionalEnum(req.query.blockingStep, 'Blocking step', blockingSteps),
		accountStatus: optionalEnum(req.query.accountStatus, 'Account status', ['active', 'inactive']),
	};

	if (filters.assignedAdvisor && !mongoose.isValidObjectId(filters.assignedAdvisor)) {
		throw new BadRequestError('Assigned advisor must be a valid advisor ID.');
	}

	if (req.query.currentSemester !== undefined && req.query.currentSemester !== '') {
		const semester = Number(req.query.currentSemester);
		if (!Number.isInteger(semester) || semester < MIN_SEMESTER || semester > MAX_SEMESTER) {
			throw new BadRequestError(`Current semester must be between ${MIN_SEMESTER} and ${MAX_SEMESTER}.`);
		}
		filters.currentSemester = semester;
	}

	sendSuccess(res, await studentService.listStudents(filters, req.user));
}

export async function getStudentDetails(req, res) {
	sendSuccess(res, await studentService.getStudentDetails(req.params.userId, req.user));
}

function academicStudentId(value) {
	if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) {
		throw new BadRequestError('Choose a valid student to view their academic records.');
	}
	return value.toLowerCase();
}

export async function getAcademicHistory(req, res) {
	const studentId = academicStudentId(req.params.userId);
	if (Object.keys(req.query).length) throw new BadRequestError('Academic history does not accept query parameters.');
	res.set('Cache-Control', 'no-store');
	sendSuccess(res, await studentService.getAcademicHistory(studentId, req.user));
}

export async function getTranscript(req, res) {
	const studentId = academicStudentId(req.params.userId);
	const year = req.query.academicYear;
	if (Object.keys(req.query).some((key) => key !== 'academicYear')
		|| typeof year !== 'string' || !/^\d{4}\/\d{4}$/.test(year)
		|| Number(year.slice(5)) !== Number(year.slice(0, 4)) + 1) {
		throw new BadRequestError('Choose an attended academic year in the form 2026/2027.');
	}
	res.set('Cache-Control', 'no-store');
	sendSuccess(res, await studentService.getTranscript(studentId, year, req.user));
}

export async function assignAdvisor(req, res) {
	if (typeof req.params.userId !== 'string' || !mongoose.isValidObjectId(req.params.userId)) {
		throw new BadRequestError('Choose a valid student from the directory.');
	}
	const input = req.body;
	if (!input || typeof input !== 'object' || Array.isArray(input)
		|| Object.keys(input).some((key) => !['advisorId', 'expectedAdvisorId'].includes(key))) {
		throw new BadRequestError('Submit only the selected advisor and the student’s current advisor.');
	}
	if (typeof input.advisorId !== 'string' || !mongoose.isValidObjectId(input.advisorId)) {
		throw new BadRequestError('Choose a valid advisor.');
	}
	if (input.expectedAdvisorId !== null && (typeof input.expectedAdvisorId !== 'string'
		|| !mongoose.isValidObjectId(input.expectedAdvisorId))) {
		throw new BadRequestError('Refresh the student details to confirm their current advisor.');
	}
	sendSuccess(res, await studentService.assignAdvisor(req.params.userId,
		{ advisorId: input.advisorId.toLowerCase(), expectedAdvisorId: input.expectedAdvisorId?.toLowerCase() ?? null }, req.user));
}

export async function listAdvisingStudents(req, res) {
	const filters = {
		search: optionalString(req.query.search, 'Search'),
		assignedAdvisor: optionalString(req.query.assignedAdvisor, 'Assigned advisor'),
		major: optionalEnum(req.query.major, 'Major', MAJORS),
		advisingReason: optionalEnum(req.query.advisingReason, 'Advising reason', ADVISING_REASONS),
		pendingRequestType: optionalEnum(req.query.pendingRequestType, 'Pending request type', PENDING_REQUEST_TYPES),
		workflowStatus: optionalEnum(req.query.workflowStatus, 'Workflow status', workflowStatuses),
		blockingStep: optionalEnum(req.query.blockingStep, 'Blocking step', blockingSteps),
	};

	if (filters.assignedAdvisor && !mongoose.isValidObjectId(filters.assignedAdvisor)) {
		throw new BadRequestError('Assigned advisor must be a valid advisor ID.');
	}

	sendSuccess(res, await studentService.listAdvisingStudents(filters));
}

export async function getAdvisingStudentDetails(req, res) {
	sendSuccess(res, await studentService.getAdvisingStudentDetails(req.params.userId));
}

export async function getMandatoryCourses(req, res) {
	sendSuccess(res, await studentService.getMandatoryCourses(req.params.userId));
}

function courseIds(value) {
	if (!Array.isArray(value) || value.length > 100 || value.some((id) => typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
		throw new BadRequestError('Submit a list of valid mandatory course IDs.');
	}
	return value.map((id) => id.toLowerCase());
}

export async function getAdvisingDraft(req, res) {
	const studentId = academicStudentId(req.params.userId);
	if (Object.keys(req.query).length) throw new BadRequestError('The advising draft does not accept query parameters.');
	sendSuccess(res, await advisingScheduleService.getDraft(studentId, req.user));
}

export async function createAdvisingDraft(req, res) {
	const studentId = academicStudentId(req.params.userId);
	if (Object.keys(req.body ?? {}).length) throw new BadRequestError('Do not include fields when opening a draft schedule.');
	sendSuccess(res, await advisingScheduleService.createDraft(studentId, req.user), 201);
}

export async function selectMandatoryCourses(req, res) {
	const studentId = academicStudentId(req.params.userId);
	if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)
		|| Object.keys(req.body).some((key) => !['courseIds', 'expectedVersion'].includes(key))
		|| !Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 0) {
		throw new BadRequestError('Submit mandatory course IDs and the current draft version.');
	}
	sendSuccess(res, await advisingScheduleService.selectMandatoryCourses(studentId, courseIds(req.body.courseIds), req.body.expectedVersion, req.user));
}

export async function addEligibleCourse(req, res) {
	const studentId = academicStudentId(req.params.userId);
	if (!mongoose.isObjectIdOrHexString(req.params.courseId) || !req.body || typeof req.body !== 'object'
		|| Array.isArray(req.body) || Object.keys(req.body).some((key) => key !== 'expectedVersion')
		|| !Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 0 || Object.keys(req.query).length) {
		throw new BadRequestError('Choose a valid course and include the current draft version.');
	}
	sendSuccess(res, await advisingScheduleService.addEligibleCourse(studentId, req.params.courseId.toLowerCase(), req.body.expectedVersion, req.user));
}

export async function runProbationWarnings(req, res) {
	if (req.body !== undefined && typeof req.body === 'object' && !Array.isArray(req.body)
		&& Object.keys(req.body).length) {
		throw new BadRequestError('The probation warning evaluation does not take any input.');
	}
	sendSuccess(res, await probationWarningService.runProbationWarningEvaluation(req.user));
}
