import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { ScheduleActivity } from '../src/models/ScheduleActivity.js';
import { SwapRequest } from '../src/models/SwapRequest.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { signSessionToken } from '../src/services/session.service.js';
import { ids } from './helpers/templateFixture.js';
import { User } from '../src/models/User.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { AdvisorAssignment } from '../src/models/AdvisorAssignment.js';
import { AdvisorProfile } from '../src/models/AdvisorProfile.js';
import { SchedulingPreference } from '../src/models/SchedulingPreference.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';

function query(read) {
  const chain = {
    sort: () => chain,
    select: () => chain,
    populate: () => chain,
    lean: async () => structuredClone(read()),
    then: (resolve, reject) => Promise.resolve(read()).then(resolve, reject),
  };
  return chain;
}

const advisorId = ids.user;
const otherAdvisorId = ids.other;
const advisingStudentId = '600000000000000000000002';
const normalStudentId = '600000000000000000000003';
const course1Id = '300000000000000000000001';
const course2Id = '300000000000000000000002';

function setupFixture(t) {
  t.mock.method(MandatoryCourseRemovalRequest, 'find', () => query(() => []));
  const state = {
    role: 'advisor',
    active: true,
    users: [
      { _id: advisorId, role: 'advisor', isActive: true, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
      { _id: otherAdvisorId, role: 'advisor', isActive: true, fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg' },
      { _id: advisingStudentId, role: 'student', isActive: true, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
      { _id: normalStudentId, role: 'student', isActive: true, fullName: 'Malak Ashraf', email: 'malak.ashraf@student.guc.edu.eg' },
    ],
    // Advising-system membership (#11-#13): removedAt set = removed advisor.
    memberships: [
      { user: advisorId, removedAt: null },
      { user: otherAdvisorId, removedAt: null },
    ],
    profiles: [
      {
        _id: '500000000000000000000002',
        user: { _id: advisingStudentId, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg', isActive: true, createdAt: new Date(), updatedAt: new Date() },
        studentId: '64-12345',
        studentType: 'advising',
        faculty: 'MET',
        major: 'CS',
        currentSemester: 3,
        academicStanding: 'probation',
        advisingReason: 'probation',
        enrollmentStatus: 'active',
        currentAdvisor: { _id: advisorId, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: '500000000000000000000003',
        user: { _id: normalStudentId, fullName: 'Malak Ashraf', email: 'malak.ashraf@student.guc.edu.eg', isActive: true, createdAt: new Date(), updatedAt: new Date() },
        studentId: '64-54321',
        studentType: 'normal',
        faculty: 'MET',
        major: 'DMET',
        currentSemester: 2,
        academicStanding: 'good',
        enrollmentStatus: 'active',
        currentAdvisor: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    terms: [
      {
        _id: ids.term,
        academicYear: '2026/2027',
        season: 'winter',
        termStartDate: new Date('2026-09-01'),
        termEndDate: new Date('2027-01-31'),
        advisingDeadline: new Date('2026-11-01T20:00:00Z'),
      },
    ],
    courseRecords: [
      {
        _id: '800000000000000000000001',
        student: advisingStudentId,
        course: { _id: course1Id, code: 'CSEN 102', name: 'Intro to CS', creditHours: 4 },
        academicYear: '2025/2026',
        sitting: 'winter',
        status: 'failed',
        grade: '5.0',
      },
      {
        _id: '800000000000000000000002',
        student: advisingStudentId,
        course: { _id: course2Id, code: 'MATH 101', name: 'Calculus I', creditHours: 4 },
        academicYear: '2025/2026',
        sitting: 'winter',
        status: 'failed',
        grade: '5.0',
      },
      {
        _id: '800000000000000000000003',
        student: advisingStudentId,
        course: { _id: course2Id, code: 'MATH 101', name: 'Calculus I', creditHours: 4 },
        academicYear: '2025/2026',
        sitting: 'spring',
        status: 'passed',
        grade: '2.3',
      },
    ],
    preferences: [
      {
        _id: '900000000000000000000001',
        student: advisingStudentId,
        term: ids.term,
        items: [
          { kind: 'preferredDay', day: 'saturday' },
          { kind: 'preferredTimeRange', startMinute: 540, endMinute: 720 },
        ],
        note: 'Prefer mornings',
        updatedAt: new Date(),
      },
    ],
  };

  t.mock.method(User, 'findById', (id) => query(() => {
    const u = state.users.find((user) => String(user._id) === String(id));
    return u ? { ...u, role: state.role, isActive: state.active } : null;
  }));

  t.mock.method(User, 'findOne', (filter) => query(() => {
    const u = state.users.find((user) => {
      if (filter._id && String(user._id) !== String(filter._id)) return false;
      if (filter.role && user.role !== filter.role) return false;
      return true;
    });
    return u ? { ...u, role: state.role, isActive: state.active } : null;
  }));

  t.mock.method(StudentProfile, 'find', (filter) => query(() => {
    let result = state.profiles;
    if (filter?.studentType) {
      result = result.filter((p) => p.studentType === filter.studentType);
    }
    return result;
  }));

  t.mock.method(StudentProfile, 'findOne', (filter) => query(() => {
    return state.profiles.find((p) => {
      if (filter.user && String(p.user._id ?? p.user) !== String(filter.user)) return false;
      return true;
    }) ?? null;
  }));

  t.mock.method(AdvisorProfile, 'find', (filter) => query(() => state.memberships
    .filter((membership) => filter?.removedAt !== null || membership.removedAt == null)
    .map((membership) => ({
      ...membership,
      user: state.users.find((user) => String(user._id) === String(membership.user)
        && user.role === 'advisor' && user.isActive) ?? null,
    }))));

  t.mock.method(AcademicTerm, 'find', () => query(() => state.terms));
  t.mock.method(AcademicTerm, 'findOne', () => query(() => state.terms[0] ?? null));
  t.mock.method(AcademicTerm, 'findById', (id) => query(() => state.terms.find((t) => String(t._id) === String(id)) ?? null));

  for (const model of [SwapRequest, ScheduleActivity, SlotChangeRequest, ExtraHoursRequest, ExitExamRequest, GraduationPlan]) {
    t.mock.method(model, 'find', () => query(() => []));
  }
  t.mock.method(Schedule, 'find', () => query(() => []));
  t.mock.method(Schedule, 'findOne', () => query(() => null));
  t.mock.method(Schedule, 'findById', () => query(() => null));

  t.mock.method(CourseRecord, 'find', (filter) => query(() => {
    return state.courseRecords.filter((r) => String(r.student) === String(filter.student));
  }));

  t.mock.method(AdvisorAssignment, 'find', () => query(() => []));
  t.mock.method(MandatoryCourseRemovalRequest, 'find', () => query(() => state.approvedRemovals ?? []));

  t.mock.method(SchedulingPreference, 'findOne', (filter) => query(() => {
    return state.preferences.find((p) => String(p.student) === String(filter.student) && String(p.term) === String(filter.term)) ?? null;
  }));

  return state;
}

test('Advisor advising student features (#50, #51, #52, #53, #58, #61)', async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-advising-test-secret';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });

  async function request(path, { method = 'GET', body = null, user = advisorId, authenticated = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (authenticated) {
      headers.Cookie = `session=${signSessionToken(user)}`;
    }
    const response = await fetch(`${origin}${path}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, ...await response.json() };
  }

  await t.test('#50 list all advising students with advisor, workflow status, blocking step', async (t) => {
    setupFixture(t);
    const r = await request('/api/students/advising');
    assert.equal(r.status, 200);
    assert.equal(r.ok, true);
    assert.equal(r.data.students.length, 1);
    const student = r.data.students[0];
    assert.equal(student.fullName, 'Omar Khaled');
    assert.equal(student.studentType, 'advising');
    assert.equal(student.assignedAdvisor.fullName, 'Amr Talaat');
    assert.equal(student.workflowStatus, 'Not Started');
    assert.equal(student.blockingStep, 'Advisor schedule creation');
    assert.ok(student.lastUpdatedAt);
  });

  await t.test('a pending slot change has the same workflow in filtered results and details', async (t) => {
    setupFixture(t);
    t.mock.method(SlotChangeRequest, 'find', () => query(() => [
      { student: advisingStudentId, createdAt: new Date() },
    ]));
    const list = await request('/api/students?pendingRequestType=slotChange');
    const detail = await request('/api/students/advising/' + advisingStudentId);
    assert.equal(list.status, 200);
    assert.equal(detail.status, 200);
    assert.equal(list.data.students.length, 1);
    for (const student of [list.data.students[0], detail.data]) {
      assert.equal(student.workflowStatus, 'Change Request Pending');
      assert.equal(student.blockingStep, 'Slot-change decision');
    }
  });
  await t.test('#52 advisor filter lists every advisor still in the advising system', async (t) => {
    const state = setupFixture(t);
    // Both advisors are offered, including one with no advisees, so an advisor can pick themselves.
    for (const path of ['/api/students/advising', '/api/students']) {
      const active = await request(path);
      assert.equal(active.status, 200);
      assert.deepEqual(active.data.filterOptions.advisors.map((advisor) => advisor.fullName), ['Amr Talaat', 'Mona Saleh']);
    }

    // Removing an advisor keeps the student's advisor and history but drops the filter option.
    state.memberships[0].removedAt = new Date();
    for (const path of ['/api/students/advising', '/api/students']) {
      const removed = await request(path);
      assert.equal(removed.status, 200);
      assert.deepEqual(removed.data.filterOptions.advisors.map((advisor) => advisor.fullName), ['Mona Saleh']);
      assert.equal(removed.data.students.length, 1);
      assert.equal(removed.data.students[0].assignedAdvisor.fullName, 'Amr Talaat');
    }
  });

  await t.test('#50 an advisor can list and open advising students assigned to other advisors', async (t) => {
    setupFixture(t);
    const list = await request('/api/students/advising', { user: otherAdvisorId });
    assert.equal(list.status, 200);
    assert.equal(list.data.students.length, 1);
    assert.equal(list.data.students[0].assignedAdvisor.fullName, 'Amr Talaat');
    const filtered = await request(`/api/students/advising?assignedAdvisor=${advisorId}`, { user: otherAdvisorId });
    assert.equal(filtered.data.students.length, 1);
    const details = await request(`/api/students/advising/${advisingStudentId}`, { user: otherAdvisorId });
    assert.equal(details.status, 200);
    assert.equal(details.data.fullName, 'Omar Khaled');
  });

  await t.test('#51 search advising students by studentId, fullName, or email', async (t) => {
    setupFixture(t);
    const r1 = await request('/api/students/advising?search=64-12345');
    assert.equal(r1.status, 200);
    assert.equal(r1.data.students.length, 1);

    const r2 = await request('/api/students/advising?search=Omar');
    assert.equal(r2.status, 200);
    assert.equal(r2.data.students.length, 1);

    const r3 = await request('/api/students/advising?search=nomatch');
    assert.equal(r3.status, 200);
    assert.equal(r3.data.students.length, 0);
  });

  await t.test('#52 filter advising students by advisor, major, advisingReason, and combined', async (t) => {
    setupFixture(t);
    const r1 = await request(`/api/students/advising?assignedAdvisor=${advisorId}`);
    assert.equal(r1.status, 200);
    assert.equal(r1.data.students.length, 1);

    const r2 = await request(`/api/students/advising?assignedAdvisor=${otherAdvisorId}`);
    assert.equal(r2.status, 200);
    assert.equal(r2.data.students.length, 0);

    const r3 = await request('/api/students/advising?major=CS&advisingReason=probation');
    assert.equal(r3.status, 200);
    assert.equal(r3.data.students.length, 1);

    const r4 = await request('/api/students/advising?major=DMET');
    assert.equal(r4.status, 200);
    assert.equal(r4.data.students.length, 0);
  });

  await t.test('#53 view advising student details, reject normal student', async (t) => {
    setupFixture(t);
    const r1 = await request(`/api/students/advising/${advisingStudentId}`);
    assert.equal(r1.status, 200);
    assert.equal(r1.ok, true);
    assert.equal(r1.data.fullName, 'Omar Khaled');
    assert.equal(r1.data.studentType, 'advising');

    const r2 = await request(`/api/students/advising/${normalStudentId}`);
    assert.equal(r2.status, 404);
    assert.equal(r2.ok, false);
  });

  await t.test('#61 view failed and unattended courses as mandatory candidates (excluding passed)', async (t) => {
    setupFixture(t);
    const r = await request(`/api/students/advising/${advisingStudentId}/mandatory-courses`);
    assert.equal(r.status, 200);
    assert.equal(r.ok, true);
    assert.equal(r.data.mandatoryCourses.length, 1);
    assert.equal(r.data.mandatoryCourses[0].code, 'CSEN 102');
    assert.equal(r.data.mandatoryCourses[0].records.length, 1);
    assert.equal(r.data.mandatoryCourses[0].records[0].status, 'failed');
  });

  await t.test('#61 excludes courses with an approved removal', async (t) => {
    const state = setupFixture(t);
    state.approvedRemovals = [{ course: course1Id }];
    const r = await request(`/api/students/advising/${advisingStudentId}/mandatory-courses`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.mandatoryCourses, []);
  });

  await t.test('#58 advisor/coordinator view student preferences in priority order', async (t) => {
    setupFixture(t);
    const r = await request(`/api/preferences/${advisingStudentId}`);
    assert.equal(r.status, 200);
    assert.equal(r.ok, true);
    assert.ok(r.data.preference);
    assert.equal(r.data.preference.items.length, 2);
    assert.equal(r.data.preference.items[0].kind, 'preferredDay');
    assert.equal(r.data.preference.note, 'Prefer mornings');
    assert.equal(r.data.term._id, ids.term);
  });

  await t.test('permissions: students cannot access advisor endpoints', async (t) => {
    const s = setupFixture(t);
    s.role = 'student';

    const r1 = await request('/api/students/advising', { user: advisingStudentId });
    assert.equal(r1.status, 403);

    const r2 = await request(`/api/students/advising/${advisingStudentId}`, { user: advisingStudentId });
    assert.equal(r2.status, 403);

    const r3 = await request(`/api/students/advising/${advisingStudentId}/mandatory-courses`, { user: advisingStudentId });
    assert.equal(r3.status, 403);

    const r4 = await request(`/api/preferences/${advisingStudentId}`, { user: advisingStudentId });
    assert.equal(r4.status, 403);
  });

  await t.test('permissions: unauthenticated requests are rejected', async (t) => {
    setupFixture(t);
    const r1 = await request('/api/students/advising', { authenticated: false });
    assert.equal(r1.status, 401);

    const r2 = await request(`/api/students/advising/${advisingStudentId}`, { authenticated: false });
    assert.equal(r2.status, 401);

    const r3 = await request(`/api/preferences/${advisingStudentId}`, { authenticated: false });
    assert.equal(r3.status, 401);
  });
});
