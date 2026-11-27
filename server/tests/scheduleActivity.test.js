import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScheduleActivity } from '../src/models/ScheduleActivity.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { exportScheduleActivity, listScheduleActivity } from '../src/services/scheduleActivity.service.js';

test('processing history exports only the displayed page of filtered records', async (t) => {
  const studentId = '640000000000000000000001';
  const entries = Array.from({ length: 31 }, (_, index) => ({
    _id: String(index + 1),
    student: { _id: studentId, fullName: 'Demo Student' },
    action: 'reopened',
    scheduleVersion: 31 - index,
    performedBy: { fullName: 'Demo Coordinator', email: 'coordinator@example.edu' },
    performedByRole: 'coordinator',
    createdAt: new Date('2026-11-25T10:00:00Z'),
    reopenReason: 'Review course selection',
  }));
  t.mock.method(StudentProfile, 'findOne', () => ({
    select: () => ({ lean: async () => ({ studentType: 'advising' }) }),
  }));
  t.mock.method(StudentProfile, 'find', () => ({
    select: () => ({ lean: async () => [{ user: studentId, studentId: '64-12345' }] }),
  }));
  t.mock.method(ScheduleActivity, 'countDocuments', async () => entries.length);
  t.mock.method(ScheduleActivity, 'find', (filter) => {
    assert.equal(String(filter.student), studentId);
    assert.equal(filter.action, 'reopened');
    let offset;
    let limit;
    return {
      sort() { return this; },
      skip(value) { offset = value; return this; },
      limit(value) { limit = value; return this; },
      populate() { return this; },
      async lean() { return entries.slice(offset, offset + limit); },
    };
  });
  const filter = { studentUserId: studentId, action: 'reopened', page: 2 };
  const displayed = await listScheduleActivity(filter);
  const [, ...lines] = (await exportScheduleActivity(filter)).split('\r\n');
  const expectedVersions = displayed.items.map((item) => item.scheduleVersion);
  assert.deepEqual(expectedVersions, [6, 5, 4, 3, 2, 1]);
  assert.deepEqual(lines.map((line) => Number(line.split(',')[3].replaceAll('"', ''))), expectedVersions);
  for (const line of lines) assert.match(line, /^"64-12345","Demo Student","Reopened",/);
});
