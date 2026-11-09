import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { User } from '../src/models/User.js';
import { PasswordResetOtp } from '../src/models/PasswordResetOtp.js';
import { requestPasswordReset } from '../src/services/auth.service.js';
import { resetEmailTransport } from '../src/services/email.service.js';

const loginEmail = 'malak.ashraf@student.guc.edu.eg';
const userId = '200000000000000000000001';

function setup(t, { smtpFails = false, configured = true, active = true } = {}) {
	const state = { otps: [], sent: [], deleted: [] };
	const previous = { host: process.env.SMTP_HOST, from: process.env.MAIL_FROM };
	if (configured) {
		process.env.SMTP_HOST = 'smtp.test.invalid';
		process.env.MAIL_FROM = 'advising@test.invalid';
	} else {
		delete process.env.SMTP_HOST;
		delete process.env.MAIL_FROM;
	}
	resetEmailTransport();
	t.after(() => {
		for (const [key, value] of [['SMTP_HOST', previous.host], ['MAIL_FROM', previous.from]]) {
			if (value === undefined) delete process.env[key]; else process.env[key] = value;
		}
		resetEmailTransport();
	});

	t.mock.method(User, 'findOne', async (filter) => (
		filter.email === loginEmail ? { _id: userId, email: loginEmail, isActive: active } : null
	));
	t.mock.method(PasswordResetOtp, 'deleteMany', async () => ({ deletedCount: 0 }));
	t.mock.method(PasswordResetOtp, 'create', async (input) => {
		const doc = { _id: `otp-${state.otps.length + 1}`, ...input };
		state.otps.push(doc);
		return doc;
	});
	t.mock.method(PasswordResetOtp, 'deleteOne', async (filter) => {
		state.deleted.push(filter._id);
		state.otps = state.otps.filter((doc) => doc._id !== filter._id);
		return { deletedCount: 1 };
	});
	t.mock.method(nodemailer, 'createTransport', () => ({
		sendMail: async (input) => {
			if (smtpFails) throw new Error('SMTP unavailable');
			state.sent.push(structuredClone(input));
			return { accepted: [input.to] };
		},
	}));
	return state;
}

test('Requirement 2 password reset OTP email (isolated mocks)', async (t) => {
	await t.test('sends a 6-digit OTP to the account login email and masks it in the response', async (t) => {
		const state = setup(t);
		const result = await requestPasswordReset(` ${loginEmail.toUpperCase()} `);
		assert.equal(state.sent.length, 1);
		const [mail] = state.sent;
		assert.equal(mail.to, loginEmail);
		assert.equal(mail.from, 'advising@test.invalid');
		assert.match(mail.text, /one-time password is \d{6}\./);
		assert.equal(state.otps.length, 1);
		assert.equal(result.message, 'OTP code sent to m***@student.guc.edu.eg.');
		assert.ok(!result.message.includes('malak'));
	});

	await t.test('discards the stored OTP and reports a clear error when delivery fails', async (t) => {
		const state = setup(t, { smtpFails: true });
		await assert.rejects(() => requestPasswordReset(loginEmail), (error) => {
			assert.equal(error.statusCode, 502);
			assert.match(error.message, /could not send the email/i);
			return true;
		});
		assert.equal(state.sent.length, 0);
		assert.equal(state.otps.length, 0);
		assert.equal(state.deleted.length, 1);
	});

	await t.test('reports that email is not set up when SMTP is not configured', async (t) => {
		const state = setup(t, { configured: false });
		await assert.rejects(() => requestPasswordReset(loginEmail), (error) => {
			assert.equal(error.statusCode, 503);
			return true;
		});
		assert.equal(state.sent.length, 0);
		assert.equal(state.otps.length, 0);
	});

	await t.test('sends nothing for unknown or deactivated accounts', async (t) => {
		const state = setup(t);
		await assert.rejects(() => requestPasswordReset('nobody@student.guc.edu.eg'), /No active account/);
		const inactive = setup(t, { active: false });
		await assert.rejects(() => requestPasswordReset(loginEmail), /No active account/);
		assert.equal(state.sent.length + inactive.sent.length, 0);
	});
});
