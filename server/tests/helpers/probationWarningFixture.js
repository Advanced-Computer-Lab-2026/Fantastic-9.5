import assert from 'node:assert/strict';
import { User } from '../../src/models/User.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { ProbationSemester } from '../../src/models/ProbationSemester.js';
import { Notification } from '../../src/models/Notification.js';
import nodemailer from 'nodemailer';
import { resetEmailTransport } from '../../src/services/email.service.js';

export const ids = {
	actor: '100000000000000000000001',
	studentUser: '200000000000000000000001',
	otherStudentUser: '200000000000000000000002',
	currentTerm: '300000000000000000000001',
	previousTerm: '300000000000000000000002',
	olderTerm: '300000000000000000000003',
	record: '400000000000000000000001',
};

const studentEmail = 'malak.ashraf@student.guc.edu.eg';

function query(read) {
	return {
		select() { return this; }, sort() { return this; }, populate() { return this; },
		lean: async () => structuredClone(await read()),
		then: (resolve, reject) => Promise.resolve().then(read).then(resolve, reject),
	};
}

function probationStudent(userId = ids.studentUser, overrides = {}) {
	return {
		user: { _id: userId, fullName: 'Malak Ashraf', email: studentEmail, ...overrides.user },
		studentId: '61-10301',
		enrollmentStatus: 'active',
		...overrides.profile,
	};
}

function term(id, academicYear, season, termStartDate) {
	return { _id: id, academicYear, season, termStartDate: new Date(termStartDate) };
}

// Mocks every model call the evaluation makes. ProbationSemester state is kept in
// state.records and behaves like the real database: the unique {student, term} index
// rejects duplicates with code 11000, so concurrent runs cannot double-warn.
export function fixture(t) {
	const state = {
		role: 'coordinator', active: true,
		currentTerm: term(ids.currentTerm, '2026/2027', 'spring', '2027-02-06T00:00:00Z'),
		upcomingTerm: null,
		previousTerm: term(ids.previousTerm, '2026/2027', 'winter', '2026-09-06T00:00:00Z'),
		oldTerm: term(ids.olderTerm, '2025/2026', 'winter', '2025-09-05T00:00:00Z'),
		profiles: [probationStudent()],
		records: [],
		registrations: [],
		emailFailures: null,
		notificationFailures: null,
		notifications: [],
		emails: [],
		writes: [],
		profileFilters: [],
		forceDuplicateCreate: false,
	};

	t.mock.method(User, 'findById', () => query(() => state.active ? { _id: ids.actor,
		fullName: 'Test Coordinator', email: 'coordinator@guc.edu.eg', role: state.role, isActive: true } : null));
	t.mock.method(AcademicTerm, 'findOne', (filter = {}) => {
		const hasTermEndDate = filter.termEndDate !== undefined;
		const isPrevious = filter.termStartDate?.$lt instanceof Date;
		const isUpcoming = typeof filter.termStartDate?.$gt === 'number' || filter.termStartDate?.$gt instanceof Date;
		return query(() => {
			if (hasTermEndDate || Object.keys(filter).length === 0) return state.currentTerm;
			if (isPrevious) return state.previousTerm;
			if (isUpcoming) return state.upcomingTerm;
			return null;
		});
	});
	t.mock.method(StudentProfile, 'find', (filter) => query(() => {
		state.profileFilters.push(structuredClone(filter));
		return state.profiles;
	}));

	t.mock.method(ProbationSemester, 'findOne', (filter) => query(() => {
		assert.deepEqual(Object.keys(filter).sort(), ['student', 'term']);
		return state.records.find((record) => record.student === filter.student && record.term === filter.term) ?? null;
	}));
	t.mock.method(ProbationSemester, 'create', async (input) => {
		if (state.records.some((record) => record.student === input.student && record.term === input.term) || state.forceDuplicateCreate) {
			throw Object.assign(new Error('Duplicate register record'), { code: 11000, keyPattern: { student: 1, term: 1 } });
		}
		const suffix = String(state.records.length + 1);
		const record = { ...structuredClone(input), _id: ids.record.slice(0, ids.record.length - suffix.length) + suffix };
		state.records.push(record);
		state.writes.push({ operation: 'create', input: structuredClone(input) });
		return structuredClone(record);
	});
	t.mock.method(ProbationSemester, 'updateOne', async (filter, update) => {
		assert.deepEqual(Object.keys(filter), ['_id']);
		const record = state.records.find((entry) => entry._id === filter._id);
		assert.ok(record, 'updateOne must target a register record the run created');
		assert.deepEqual(Object.keys(update), ['$set']);
		assert.ok(Object.keys(update.$set).every((key) => key === 'warnedAt' && update.$set[key] instanceof Date));
		record.warnedAt = update.$set.warnedAt;
		state.writes.push({ operation: 'update', filter: structuredClone(filter), update: structuredClone(update) });
		return { modifiedCount: 1 };
	});

	t.mock.method(Notification, 'create', async (input) => {
		if (state.notificationFailures?.includes('Notification.create')) throw new Error('Inbox unavailable');
		state.notifications.push(structuredClone(input));
		return structuredClone(input);
	});
	// Emails go out over SMTP: point the service at a mocked transport so tests never
	// send real mail, and capture each message as { from, to, subject, text }.
	const previousEnv = { host: process.env.SMTP_HOST, from: process.env.MAIL_FROM };
	process.env.SMTP_HOST = 'smtp.test.invalid';
	process.env.MAIL_FROM = 'advising@test.invalid';
	resetEmailTransport();
	t.mock.method(nodemailer, 'createTransport', () => ({
		sendMail: async (input) => {
			if (state.emailFailures?.includes('sendMail')) throw new Error('SMTP unavailable');
			state.emails.push(structuredClone(input));
			return { accepted: [input.to] };
		},
	}));
	t.after(() => {
		for (const [key, value] of [['SMTP_HOST', previousEnv.host], ['MAIL_FROM', previousEnv.from]]) {
			if (value === undefined) delete process.env[key]; else process.env[key] = value;
		}
		resetEmailTransport();
	});

	return state;
}

export { studentEmail, probationStudent };
