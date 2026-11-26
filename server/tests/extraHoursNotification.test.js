import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { DeferredCharge } from '../src/models/DeferredCharge.js';
import { ExtraHoursPayment } from '../src/models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { Schedule } from '../src/models/Schedule.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { cancelApprovedRequest, requestExtraHours } from '../src/services/extraHours.service.js';
import { captureCoordinatorNotifications } from './helpers/coordinatorNotificationCapture.js';

const coordinatorId = '640000000000000000000005';
const advisorId = '640000000000000000000003';
const studentId = '640000000000000000000001';
const termId = '670000000000000000000001';
const courseId = '650000000000000000000001';
const requestId = '680000000000000000000001';

function query(value) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    lean: async () => value,
  };
  return chain;
}

test('US 120 extra-hours request and financial-reversal notifications', async (t) => {
  await t.test('requesting extra hours notifies the Coordinator with its request reference', async (t) => {
    const profile = {
      studentType: 'advising',
      major: 'CS',
      currentSemester: 5,
      academicStanding: 'good',
      gpa: 2,
      user: { fullName: 'Test Student', email: 'student@student.guc.edu.eg', isActive: true },
    };
    const course = {
      _id: courseId,
      code: 'CSEN 501',
      name: 'Software Engineering',
      creditHours: 2,
      offeringSeasons: ['winter'],
    };
    const term = { _id: termId, season: 'winter' };
    const studentSchedule = { entries: [] };
    t.mock.method(StudentProfile, 'findOne', () => query(profile));
    t.mock.method(AcademicTerm, 'findById', () => query(term));
    t.mock.method(ExtraHoursRequest, 'findOne', () => query(null));
    t.mock.method(Schedule, 'findOne', () => query(studentSchedule));
    t.mock.method(CourseOffering, 'find', () => query([{
      _id: '660000000000000000000001',
      course: { _id: courseId, code: course.code, offeringSeasons: course.offeringSeasons },
    }]));
    t.mock.method(CourseRecord, 'find', () => query([]));
    t.mock.method(Course, 'find', () => query([course]));
    t.mock.method(ExtraHoursRequest, 'create', async (fields) => ({ _id: requestId, ...fields }));
    const notifications = captureCoordinatorNotifications(t, coordinatorId);

    await requestExtraHours(studentId, { termId, courseIds: [courseId] }, {
      id: advisorId,
      role: 'advisor',
      fullName: 'Test Advisor',
    });

    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].title, 'Extra-hours request needs review');
    assert.deepEqual(notifications[0].related, { kind: 'extraHoursRequest', item: requestId });
    assert.match(notifications[0].dedupeKey, new RegExp(requestId));
  });

  for (const charge of ['paid', 'deferred']) {
    await t.test(`cancelling an approved ${charge} request notifies the Coordinator to reverse it`, async (t) => {
      const request = {
        _id: requestId,
        decision: 'approved',
        cancelledAt: null,
        save: async () => {},
      };
      t.mock.method(ExtraHoursRequest, 'findById', async () => request);
      t.mock.method(ExtraHoursPayment, 'exists', async () => charge === 'paid' ? { _id: 'payment' } : null);
      t.mock.method(DeferredCharge, 'exists', async () => charge === 'deferred' ? { _id: 'charge' } : null);
      const notifications = captureCoordinatorNotifications(t, coordinatorId);

      await cancelApprovedRequest(requestId, 'Test cancellation', { id: coordinatorId, role: 'coordinator' });

      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].title, 'Extra-hours reversal needs action');
      assert.deepEqual(notifications[0].related, { kind: 'extraHoursRequest', item: requestId });
      assert.match(notifications[0].message, charge === 'paid' ? /refund/ : /deferred charge.*cancelled/);
    });
  }
});
