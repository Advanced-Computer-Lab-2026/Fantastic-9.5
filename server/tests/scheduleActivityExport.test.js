import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScheduleActivity } from '../src/models/ScheduleActivity.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { exportScheduleActivity } from '../src/services/scheduleActivity.service.js';

const studentUserId = '64a000000000000000000001';

function query(value) {
  let offset = 0;
  let size = Infinity;
  const chain = {
    select: () => chain,
    sort: () => chain,
    skip: (nextOffset) => { offset = nextOffset; return chain; },
    limit: (nextSize) => { size = nextSize; return chain; },
    populate: () => chain,
    lean: async () => Array.isArray(value) ? value.slice(offset, offset + size) : value,
  };
  return chain;
}

test('schedule activity export matches the requested displayed page and filters', async (t) => {
  const entries = Array.from({ length: 27 }, (_, index) => ({
    _id: `64b0000000000000000000${String(index + 1).padStart(2, '0')}`,
    student: { _id: studentUserId, fullName: 'Test Student' },
    action: 'processed',
    scheduleVersion: index + 1,
    performedBy: { fullName: 'Test Coordinator', email: 'test@guc.edu.eg', role: 'coordinator' },
    performedByRole: 'coordinator',
    term: { season: 'Spring', academicYear: '2026/2027' },
    createdAt: new Date('2026-11-20T10:00:00Z'),
    reopenReason: null,
  }));
  let activityFilter;
  let skip;
  let limit;
  t.mock.method(StudentProfile, 'find', (filter) => query(
    filter.studentType
      ? [{ user: studentUserId }]
      : [{ user: studentUserId, studentId: '64-12345' }],
  ));
  t.mock.method(ScheduleActivity, 'find', (filter) => {
    activityFilter = filter;
    const result = query(entries);
    const originalSkip = result.skip;
    result.skip = (value) => { skip = value; return originalSkip(value); };
    const originalLimit = result.limit;
    result.limit = (value) => { limit = value; return originalLimit(value); };
    return result;
  });

  const csv = await exportScheduleActivity({ page: 2, action: 'processed' });
  const rows = csv.split('\r\n');
  assert.equal(activityFilter.action, 'processed');
  assert.equal(skip, 25);
  assert.equal(limit, 25);
  assert.equal(rows.length, 3);
  assert.match(rows[1], /"26"/);
  assert.match(rows[2], /"27"/);
});
