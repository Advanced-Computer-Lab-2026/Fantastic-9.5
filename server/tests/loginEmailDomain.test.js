import test from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { login, requestPasswordReset } from '../src/services/auth.service.js';

const notGuc = /Use your GUC email address, ending in @guc\.edu\.eg or @student\.guc\.edu\.eg\./;

test('Requirement 1 and 2: only GUC email addresses are accepted (isolated mocks)', async (t) => {
  await t.test('login refuses a non-GUC email with a specific message before any database read', async (t) => {
    const findOne = t.mock.method(User, 'findOne', () => { throw new Error('must not query'); });
    for (const email of ['someone@gmail.com', 'amr.talaat@guc.edu.eg.evil.com', 'x@studentguc.edu.eg']) {
      await assert.rejects(() => login(email, 'Password123!'), (error) => {
        assert.equal(error.statusCode, 400);
        assert.match(error.message, notGuc);
        return true;
      });
    }
    assert.equal(findOne.mock.callCount(), 0);
  });

  await t.test('password reset refuses a non-GUC email with the same message', async (t) => {
    const findOne = t.mock.method(User, 'findOne', () => { throw new Error('must not query'); });
    await assert.rejects(() => requestPasswordReset('someone@gmail.com'), (error) => {
      assert.equal(error.statusCode, 400);
      assert.match(error.message, notGuc);
      return true;
    });
    assert.equal(findOne.mock.callCount(), 0);
  });

  await t.test('staff and student GUC emails still reach the account lookup', async (t) => {
    const seen = [];
    t.mock.method(User, 'findOne', (filter) => {
      seen.push(filter.email);
      return { select: async () => null };
    });
    for (const email of [' Amr.Talaat@GUC.edu.eg ', 'malak.ashraf@student.guc.edu.eg']) {
      await assert.rejects(() => login(email, 'Password123!'), (error) => {
        assert.equal(error.statusCode, 401);
        assert.equal(error.message, 'Invalid email or password.');
        return true;
      });
    }
    assert.deepEqual(seen, ['amr.talaat@guc.edu.eg', 'malak.ashraf@student.guc.edu.eg']);
  });
});
