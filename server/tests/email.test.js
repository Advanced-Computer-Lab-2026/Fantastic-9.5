import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendEmail } from '../src/services/email.service.js';
import { emailFixture } from './helpers/emailFixture.js';

test('Email delivery (isolated HTTP provider mock)', async (t) => {
  const input = { to: 'advisor@guc.edu.eg', subject: 'Membership update', text: 'You have been added.', idempotencyKey: 'membership/test-event' };
  await t.test('uses the documented API with the configured sender and a retry-safe key', async (t) => {
    const state = emailFixture(t);
    await sendEmail(input);
    assert.equal(state.emails.length, 1);
    const request = state.emails[0];
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.Authorization, 'Bearer email-test-only-key');
    assert.equal(request.headers['Idempotency-Key'], input.idempotencyKey);
    assert.deepEqual(request.body, { from: process.env.EMAIL_FROM, to: [input.to], subject: input.subject, text: input.text });
    assert.ok(request.signal instanceof AbortSignal);
  });
  for (const key of ['RESEND_API_KEY', 'EMAIL_FROM']) await t.test(`missing ${key} never sends`, async (t) => {
    const state = emailFixture(t); delete process.env[key];
    await assert.rejects(() => sendEmail(input), { statusCode: 503 });
    assert.equal(state.emails.length, 0);
  });
  for (const status of [401, 422, 429, 503]) await t.test(`provider HTTP ${status} produces a safe error`, async (t) => {
    const state = emailFixture(t); state.status = status;
    state.response = { message: 'private provider diagnostic' };
    await assert.rejects(() => sendEmail(input), (error) => error.statusCode === 502 && !error.message.includes('private'));
  });
  for (const failure of [new Error('Network failure'), Object.assign(new Error('Timed out'), { name: 'TimeoutError' })]) {
    await t.test(`${failure.name} is actionable`, async (t) => {
      const state = emailFixture(t); state.failure = failure;
      await assert.rejects(() => sendEmail(input), { statusCode: 502, message: 'The email service is unavailable. Please try again.' });
    });
  }
  await t.test('invalid JSON and missing provider confirmation are not reported as sent', async (t) => {
    const state = emailFixture(t); state.invalidJson = true;
    await assert.rejects(() => sendEmail(input), { statusCode: 502 });
    state.invalidJson = false; state.response = {};
    await assert.rejects(() => sendEmail(input), { statusCode: 502 });
  });
});
