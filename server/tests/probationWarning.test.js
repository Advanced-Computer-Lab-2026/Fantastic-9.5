import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { EMAIL_DOMAINS } from '../src/constants/academicRules.js';
import { fixture, ids, probationStudent, studentEmail } from './helpers/probationWarningFixture.js';

test('Requirement 118 probation warning emails (isolated database mocks)', async (t) => {
	const previousSecret = process.env.JWT_SECRET;
	process.env.JWT_SECRET = 'probation-warning-test-only-secret';
	const server = app.listen(0, '127.0.0.1');
	await new Promise((resolve) => server.once('listening', resolve));
	const base = `http://127.0.0.1:${server.address().port}/api/students`;
	t.after(async () => {
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
		if (previousSecret === undefined) delete process.env.JWT_SECRET;
		else process.env.JWT_SECRET = previousSecret;
	});

	async function request(state, { withBody = false, body } = {}) {
		const response = await fetch(`${base}/probation-warnings`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json',
				Cookie: `session=${signSessionToken(ids.actor)}` },
			...(withBody ? { body: JSON.stringify(body ?? {}) } : {}),
		});
		return { status: response.status, body: await response.json() };
	}

	await t.test('requires an authenticated session', async (t) => {
		const state = fixture(t);
		const response = await fetch(`${base}/probation-warnings`, { method: 'POST' });
		assert.equal(response.status, 401);
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
	});
	for (const role of ['advisor', 'student']) {
		await t.test(`rejects a ${role} account`, async (t) => {
			const state = fixture(t); state.role = role;
			const result = await request(state);
			assert.equal(result.status, 403);
			assert.equal(state.writes.length, 0);
			assert.equal(state.notifications.length, 0);
			assert.equal(state.emails.length, 0);
		});
	}
	await t.test('rejects deactivated accounts', async (t) => {
		const state = fixture(t); state.active = false;
		const result = await request(state);
		assert.equal(result.status, 401);
	});
	for (const role of ['coordinator', 'admin']) {
		await t.test(`accepts a ${role} account`, async (t) => {
			const state = fixture(t); state.role = role; state.previousTerm = null;
			const result = await request(state);
			assert.equal(result.status, 200);
			assert.equal(result.body.data.evaluated, 1);
			assert.equal(result.body.data.warned.length, 0);
		});
	}
	await t.test('rejects request bodies with input', async (t) => {
		const state = fixture(t);
		const result = await request(state, { withBody: true, body: { semester: 'spring' } });
		assert.equal(result.status, 400);
		assert.match(result.body.error.message, /does not take any input/);
		assert.equal(state.writes.length, 0);
	});
	await t.test('fails cleanly when no academic term exists', async (t) => {
		const state = fixture(t);
		state.currentTerm = null;
		state.previousTerm = null;
		const result = await request(state);
		assert.equal(result.status, 404);
		assert.match(result.body.error.message, /No academic term exists yet/);
		assert.equal(state.writes.length, 0);
	});

	await t.test('only considers advising students on probation', async (t) => {
		const state = fixture(t);
		state.previousTerm = null;
		await request(state);
		assert.deepEqual(state.profileFilters, [{ studentType: 'advising', academicStanding: 'probation' }]);
	});

	await t.test('warns exactly once after the second consecutive probation semester', async (t) => {
		const state = fixture(t);
		// The previous term's evaluation confirmed the student was on probation.
		state.records = [{ student: ids.studentUser, term: ids.previousTerm, warnedAt: null, _id: ids.record }];
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.term.season, 'spring');
		assert.equal(result.body.data.previousTerm.season, 'winter');
		assert.deepEqual(result.body.data.warned, [{
			studentId: '61-10301',
			email: studentEmail,
			semesters: ['2026/2027 winter', '2026/2027 spring'],
			emailStatus: 'sent',
		}]);
		assert.deepEqual(result.body.data.skipped, []);
		assert.equal(state.writes.length, 2); // register record + warnedAt update
		const record = state.records.find((entry) => entry.term === ids.currentTerm);
		assert.equal(record.student, ids.studentUser);
		assert.ok(record.warnedAt instanceof Date);
		assert.equal(state.notifications.length, 1);
		assert.equal(state.emails.length, 1);
		const email = state.emails[0];
		assert.equal(email.to, studentEmail);
		assert.equal(email.from, 'advising@test.invalid');
		assert.match(email.subject, /2026\/2027 winter and 2026\/2027 spring/);
		assert.ok(email.text.includes('Dear Malak Ashraf'));
		assert.ok(email.text.includes('two consecutive semesters'));
		assert.ok(email.text.includes('exposed to termination from the university'));
	});

	await t.test('rerunning the evaluation never sends duplicate warnings', async (t) => {
		const state = fixture(t);
		state.records = [{ student: ids.studentUser, term: ids.previousTerm, warnedAt: null, _id: ids.record }];
		await request(state);
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.warned.length, 0);
		assert.deepEqual(result.body.data.skipped, [{
			studentId: '61-10301',
			email: studentEmail,
			reason: 'already evaluated for this semester',
		}]);
		assert.equal(state.notifications.length, 1);
		assert.equal(state.emails.length, 1);
		assert.equal(state.writes.length, 2);
	});

	await t.test('records the first probation semester without a warning', async (t) => {
		const state = fixture(t); state.previousTerm = null;
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.warned.length, 0);
		assert.deepEqual(result.body.data.skipped, [{
			studentId: '61-10301',
			email: studentEmail,
			reason: 'the previous semester was not on probation; the pair is not complete yet',
		}]);
		assert.equal(state.records.length, 1);
		assert.equal(state.records[0].warnedAt, null);
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
	});

	await t.test('does not re-warn a student already warned during this probation period', async (t) => {
		const state = fixture(t);
		state.records = [{
			student: ids.studentUser, term: ids.previousTerm,
			warnedAt: new Date('2027-01-20T10:00:00Z'), _id: ids.record,
		}];
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.warned.length, 0);
		assert.deepEqual(result.body.data.skipped, [{
			studentId: '61-10301',
			email: studentEmail,
			reason: 'already warned during this probation period',
		}]);
		assert.equal(state.records.length, 2); // previous warned record + new register record
		assert.equal(state.records.find((record) => record.term === ids.currentTerm).warnedAt, null);
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
	});

	await t.test('the consecutive count resets after an unevaluated semester on good standing', async (t) => {
		const state = fixture(t);
		// The student was warned in an older term, left probation (no register record
		// for the immediately previous term) and is on probation again now.
		state.records = [{
			student: ids.studentUser, term: ids.olderTerm,
			warnedAt: new Date('2025-11-20T10:00:00Z'), _id: ids.record,
		}];
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.deepEqual(result.body.data.skipped[0].reason,
			'the previous semester was not on probation; the pair is not complete yet');
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
		assert.equal(state.writes.length, 1);
	});

	await t.test('skips inactive enrollments, deactivated accounts and invalid emails silently', async (t) => {
		const state = fixture(t);
		state.profiles = [
			probationStudent(ids.studentUser, { profile: { enrollmentStatus: 'inactive' } }),
			{ user: null, studentId: '61-10302', enrollmentStatus: 'active' }, // deactivated account: populate match drops it
			probationStudent(ids.otherStudentUser, { user: { fullName: 'Bad Domain', email: 'malak@gmail.com' } }),
			probationStudent(ids.studentUser, { user: { email: `staff${EMAIL_DOMAINS.staff}` } }),
			probationStudent(ids.studentUser, { user: { email: 'someone@notguc.org' } }),
		];
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.evaluated, 0);
		assert.deepEqual(result.body.data.warned, []);
		assert.deepEqual(result.body.data.skipped, []);
		assert.equal(state.writes.length, 0);
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
	});

	await t.test('a duplicate-key create cannot send a second warning', async (t) => {
		const state = fixture(t);
		state.forceDuplicateCreate = true;
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.deepEqual(result.body.data.warned, []);
		assert.deepEqual(result.body.data.skipped, [{
			studentId: '61-10301',
			email: studentEmail,
			reason: 'already evaluated for this semester',
		}]);
		assert.equal(state.records.length, 0);
		assert.equal(state.notifications.length, 0);
		assert.equal(state.emails.length, 0);
	});

	await t.test('a failed delivery never fails the evaluation or rolls back the register', async (t) => {
		const state = fixture(t);
		state.emailFailures = ['sendMail'];
		state.notificationFailures = ['Notification.create'];
		// The previous term's evaluation confirmed the student was on probation.
		state.records = [{ student: ids.studentUser, term: ids.previousTerm, warnedAt: null, _id: ids.record }];
		const result = await request(state);
		assert.equal(result.status, 200);
		assert.equal(result.body.data.warned.length, 1);
		assert.equal(result.body.data.warned[0].emailStatus, 'failed');
		assert.equal(state.records.length, 2); // previous evaluation record + this term's record
		assert.equal(state.records.find((entry) => entry.term === ids.currentTerm).warnedAt instanceof Date, true);
	});
});
