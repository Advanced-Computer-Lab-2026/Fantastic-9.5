// The one seed: WIPES every collection below, then fills the database MONGO_URI points to with
// everything needed to demo and evaluate the app: the base accounts and timetable (this file),
// the Sprint 2 records (sprint2.js) and one `test.*` account per scenario (scenarios.js).
// Run with: cd server && npm run seed
// It asks you to type the database name first; add `-- --force` to skip the prompt.
// Every login is listed in CREDENTIALS.md at the repository root, and printed at the end.
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import readline from 'node:readline/promises';
import connectDB from '../config/db.js';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { AdvisorAssignment } from '../models/AdvisorAssignment.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { Schedule } from '../models/Schedule.js';
import { SchedulingPreference } from '../models/SchedulingPreference.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Notification } from '../models/Notification.js';
import { PasswordResetOtp } from '../models/PasswordResetOtp.js';
import { courses as courseData } from './curriculum.js';
import { admin, coordinator, advisors, normalStudents, advisingStudents, studentEmail } from './people.js';
import { buildTermTimetable, entryFor } from './timetable.js';
import { SPRINT2_MODELS, prepareSprint2Schedules, seedSprint2 } from './sprint2.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { ProbationSemester } from '../models/ProbationSemester.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { seedScenarios } from './scenarios.js';

// Never send real email from a seed: the services used by the scenarios notify by email when SMTP is set.
delete process.env.SMTP_HOST;
delete process.env.MAIL_FROM;
// Deferring extra hours (#92) needs an installment date; use one two months ahead if .env has none.
process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE ||= (() => {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() + 2, 1);
  return date.toISOString().slice(0, 10);
})();

const PASSWORD = 'Password123!';
const CURRENT_YEAR_START = 2026; // current term is Winter 2026/2027
const newId = () => new mongoose.Types.ObjectId();
const seasonOf = (semester) => (semester % 2 === 1 ? 'winter' : 'spring');

const ALL_MODELS = [
  User, StudentProfile, AdvisorProfile, AdvisorAssignment, AcademicTerm, Course, CourseOffering,
  ScheduleTemplate, Schedule, SchedulingPreference, CourseRecord, Wallet, WalletTransaction,
  Notification, PasswordResetOtp, ...SPRINT2_MODELS, GraduationPlan, ExitExamRequest, ProbationSemester, SwapRequest,
];

// The current term's deadlines are late in the term so no advising or swap action is
// blocked while testing or during an evaluation. Edit the term (#17) to test a passed deadline.
const TERMS = [
  {
    academicYear: '2025/2026', season: 'spring',
    termStartDate: '2026-02-07', termEndDate: '2026-06-27', teachingStartDate: '2026-02-14',
    teachingEndDate: '2026-06-04', advisingDeadline: '2026-02-12', swapDeadline: '2026-02-21',
  },
  {
    academicYear: '2026/2027', season: 'winter',
    termStartDate: '2026-09-12', termEndDate: '2027-01-30', teachingStartDate: '2026-09-19',
    teachingEndDate: '2027-01-07', advisingDeadline: '2027-01-10', swapDeadline: '2027-01-15',
  },
  {
    academicYear: '2026/2027', season: 'spring',
    termStartDate: '2027-02-06', termEndDate: '2027-06-26', teachingStartDate: '2027-02-13',
    teachingEndDate: '2027-06-03', advisingDeadline: '2027-02-11', swapDeadline: '2027-02-20',
  },
];

async function resetDatabase() {
  for (const model of ALL_MODELS) {
    await model.deleteMany({});
    await model.syncIndexes(); // also drops stale indexes from older schema versions
  }
}

async function seedUsers() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const toUser = (person, role) => ({
    _id: newId(),
    fullName: person.fullName,
    email: person.email ?? studentEmail(person.fullName),
    role,
    passwordHash,
    isActive: person.isActive ?? true,
  });

  const users = {
    admin: toUser(admin, 'admin'),
    coordinator: toUser(coordinator, 'coordinator'),
    advisors: Object.fromEntries(advisors.map((a) => [a.key, toUser(a, 'advisor')])),
    normal: normalStudents.map((s) => toUser(s, 'student')),
    advising: advisingStudents.map((s) => toUser(s, 'student')),
  };
  await User.insertMany([
    users.admin, users.coordinator, ...Object.values(users.advisors), ...users.normal, ...users.advising,
  ]);
  return users;
}

async function seedCourses() {
  const idByCode = new Map(courseData.map((c) => [c.code, newId()]));
  const docs = courseData.map(({ prerequisiteCodes, ...course }) => ({
    ...course,
    _id: idByCode.get(course.code),
    prerequisites: prerequisiteCodes.map((code) => {
      if (!idByCode.has(code)) throw new Error(`${course.code}: unknown prerequisite ${code}`);
      return idByCode.get(code);
    }),
  }));
  await Course.insertMany(docs);
  return { docs, idByCode };
}

function buildSchedules(users, term, offerings, templates) {
  const templateFor = (major, semester, group) =>
    templates.find((t) => t.major === major && t.semester === semester && t.groupNumber === group);
  const electives = offerings.filter((o) => o.courseType === 'elective').slice(0, 2);

  const normal = normalStudents.map((s, i) => {
    const template = templateFor(s.major, s.semester, s.group);
    return {
      student: users.normal[i]._id,
      term: term._id,
      template: template._id,
      entries: template.entries,
      processedAt: term.termStartDate,
      processedBy: users.coordinator._id,
      lastUpdatedBy: users.coordinator._id,
    };
  });

  const advising = advisingStudents.flatMap((s, i) => {
    if (s.scheduleState === 'none') return [];
    const advisorId = users.advisors[s.advisor]._id;
    let entries = templateFor(s.major, s.semester, s.group).entries;
    if (s.semester === 9) entries = [...entries, ...electives.map((o) => entryFor(o, 1))];
    if (s.scheduleState === 'draft') entries = entries.slice(0, Math.ceil(entries.length / 2));

    const reviewed = s.scheduleState !== 'draft';
    const processed = s.scheduleState === 'processed';
    return [{
      student: users.advising[i]._id,
      term: term._id,
      template: null,
      entries,
      readyForReviewAt: reviewed ? new Date('2026-09-20') : null,
      readyForReviewBy: reviewed ? advisorId : null,
      processedAt: processed ? new Date('2026-09-25') : null,
      processedBy: processed ? users.coordinator._id : null,
      lastUpdatedBy: processed ? users.coordinator._id : advisorId,
    }];
  });

  return [...normal, ...advising];
}

// Keeps assignedCount consistent with the seeded schedules.
function countSeats(offerings, schedules) {
  const slotById = new Map(offerings.flatMap((o) => o.slots.map((s) => [String(s._id), s])));
  for (const { entries } of schedules) {
    for (const entry of entries) {
      for (const slotId of [entry.lectureSlot, entry.tutorialSlot, entry.labSlot]) {
        if (!slotId) continue;
        const slot = slotById.get(String(slotId));
        slot.assignedCount += 1;
        if (slot.assignedCount > slot.capacity) throw new Error('Seed overfilled a slot');
      }
    }
  }
}

async function seedPeopleProfiles(users) {
  await StudentProfile.insertMany([
    ...normalStudents.map((s, i) => ({
      user: users.normal[i]._id,
      studentId: s.studentId,
      studentType: 'normal',
      major: s.major,
      currentSemester: s.semester,
      studyGroup: s.group,
      academicStanding: 'good',
      gpa: s.gpa,
    })),
    ...advisingStudents.map((s, i) => ({
      user: users.advising[i]._id,
      studentId: s.studentId,
      studentType: 'advising',
      major: s.major,
      currentSemester: s.semester,
      studyGroup: s.group,
      academicStanding: s.standing,
      gpa: s.gpa,
      advisingReason: s.reason,
      currentAdvisor: s.advisor ? users.advisors[s.advisor]._id : null,
      enrollmentStatus: s.enrollmentStatus ?? 'active',
    })),
  ]);

  await AdvisorProfile.insertMany(
    advisors.map((a) => ({
      user: users.advisors[a.key]._id,
      addedAt: new Date('2025-09-01'),
      removedAt: a.removed ? new Date('2026-06-30') : null,
    }))
  );

  const assignment = (studentIndex, advisorKey, endedAt = null) => ({
    student: users.advising[studentIndex]._id,
    advisor: users.advisors[advisorKey]._id,
    assignedBy: users.coordinator._id,
    endedAt,
  });
  await AdvisorAssignment.insertMany(
    advisingStudents.flatMap((s, i) => [
      ...(s.previousAdvisor ? [assignment(i, s.previousAdvisor, new Date('2026-06-30'))] : []),
      ...(s.advisor ? [assignment(i, s.advisor)] : []),
    ])
  );
}

async function seedCourseRecords(users, courseDocs) {
  const mandatoryBySemester = (major, semester) =>
    courseDocs.filter((c) => c.type !== 'elective' && c.curriculum.some((p) => p.major === major && p.semester === semester));
  const GOOD_GRADES = ['A+', 'A', 'A-', 'B+', 'B'];
  const WEAK_GRADES = ['B-', 'C+', 'C', 'C-', 'D'];

  const students = [
    ...normalStudents.map((s, i) => ({ ...s, user: users.normal[i], standing: 'good', failures: false })),
    ...advisingStudents.map((s, i) => ({
      ...s,
      user: users.advising[i],
      failures: s.reason === 'probation' || s.reason === 'failedOrUnattended',
    })),
  ];

  const records = students.flatMap((s, studentIndex) => {
    const grades = s.standing === 'probation' ? WEAK_GRADES : GOOD_GRADES;
    const rows = [];
    for (let semester = 1; semester < s.semester; semester++) {
      const yearStart = CURRENT_YEAR_START - Math.ceil((s.semester - semester) / 2);
      const academicYear = `${yearStart}/${yearStart + 1}`;
      mandatoryBySemester(s.major, semester).forEach((course, courseIndex) => {
        const base = { student: s.user._id, course: course._id, academicYear };
        if (s.failures && semester === s.semester - 2 && courseIndex === 0) {
          rows.push({ ...base, sitting: seasonOf(semester), status: 'failed', grade: 'F' });
          rows.push({ ...base, sitting: 'makeup1', status: 'failed', grade: 'F' });
        } else if (s.failures && semester === s.semester - 1 && courseIndex === 1) {
          rows.push({ ...base, sitting: seasonOf(semester), status: 'unattended' });
        } else {
          const grade = grades[(studentIndex + courseIndex) % grades.length];
          rows.push({ ...base, sitting: seasonOf(semester), status: 'passed', grade });
        }
      });
    }
    if ((s.enrollmentStatus ?? 'active') === 'active') {
      for (const course of mandatoryBySemester(s.major, s.semester)) {
        rows.push({
          student: s.user._id,
          course: course._id,
          academicYear: `${CURRENT_YEAR_START}/${CURRENT_YEAR_START + 1}`,
          sitting: 'winter',
          status: 'current',
        });
      }
    }
    return rows;
  });

  await CourseRecord.insertMany(records);
  return records.length;
}

async function seedWallets(users) {
  // Amounts in piastres: 250000 = 2,500 EGP
  const history = [
    [['refundCredit', 250000], ['paymentDebit', 100000]],
    [['refundCredit', 75000]],
    [],
    [['refundCredit', 120000], ['paymentDebit', 120000]],
  ];

  let transactionCount = 0;
  for (const [i, user] of users.advising.entries()) {
    const wallet = { _id: newId(), student: user._id, balance: 0 };
    const transactions = (history[i] ?? []).map(([type, amount]) => {
      wallet.balance += type === 'refundCredit' ? amount : -amount;
      return { wallet: wallet._id, type, amount, balanceAfter: wallet.balance };
    });
    await Wallet.create(wallet);
    if (transactions.length) await WalletTransaction.insertMany(transactions);
    transactionCount += transactions.length;
  }
  return transactionCount;
}

async function seedPreferencesAndNotifications(users, term, idByCode) {
  const byName = (name) => users.advising[advisingStudents.findIndex((s) => s.fullName === name)]._id;

  await SchedulingPreference.insertMany([
    {
      student: byName('Mariam Hassan'),
      term: term._id,
      items: [
        { kind: 'dayOff', day: 'thursday' },
        { kind: 'avoidedTimeRange', startMinute: 945, endMinute: 1035 },
        { kind: 'preferredDay', day: 'sunday' },
      ],
      note: 'I work part-time on Thursdays.',
    },
    {
      student: byName('Youssef Adel'),
      term: term._id,
      items: [
        { kind: 'preferredGroup', course: idByCode.get('CSEN 301'), groupNumber: 2 },
        { kind: 'avoidedDay', day: 'saturday' },
      ],
    },
    {
      student: byName('Karim Mostafa'),
      term: term._id,
      items: [{ kind: 'preferredTimeRange', startMinute: 495, endMinute: 795 }],
      note: 'Morning classes please, I commute from far away.',
    },
  ]);

  const read = new Date('2026-09-26');
  const notifications = [
    { recipient: users.coordinator._id, title: 'Offerings published', message: 'Winter 2026/2027 course offerings are now published.', readAt: read },
    { recipient: users.admin._id, title: 'Term created', message: 'Winter 2026/2027 was created successfully.' },
    ...advisors.map((a) => ({
      recipient: users.advisors[a.key]._id,
      title: a.removed ? 'Removed from advising' : 'Added to advising',
      message: a.removed
        ? 'You have been removed from the advising system.'
        : 'You have been added to the advising system.',
      readAt: a.removed ? null : read,
    })),
    ...users.normal.map((u) => ({
      recipient: u._id,
      title: 'Schedule ready',
      message: 'Your Winter 2026/2027 schedule is ready to view.',
    })),
    ...advisingStudents.flatMap((s, i) => {
      if (s.scheduleState === 'processed') {
        return [{ recipient: users.advising[i]._id, title: 'Schedule processed', message: 'Your schedule has been processed and is final.' }];
      }
      if (s.scheduleState === 'readyForReview') {
        return [{ recipient: users.advising[i]._id, title: 'Draft ready for review', message: 'Your advisor marked your draft schedule ready for review.' }];
      }
      return [];
    }),
  ];
  await Notification.insertMany(notifications);
  return notifications.length;
}

// The seed wipes every collection in the database MONGO_URI points to, and the team
// shares one Atlas database, so ask before doing it. `--force` skips the prompt.
async function confirmWipe() {
  if (process.argv.includes('--force')) return;
  const dbName = process.env.MONGO_URI?.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/)?.[1] || 'test';
  if (!process.stdin.isTTY) {
    throw new Error('Refusing to wipe the database without confirmation. Run it in a terminal, or pass --force.');
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`This wipes every collection in "${dbName}". Type its name to continue: `);
  rl.close();
  if (answer.trim() !== dbName) throw new Error('Name did not match. Nothing was changed.');
}

async function main() {
  await confirmWipe();
  await connectDB();
  const { name, host } = mongoose.connection;
  console.log(`Seeding database "${name}" on ${host} (all collections will be wiped)`);

  await resetDatabase();
  const users = await seedUsers();
  const terms = await AcademicTerm.insertMany(TERMS);
  const currentTerm = terms[1];
  const { docs: courseDocs, idByCode } = await seedCourses();

  const { offerings, templates } = buildTermTimetable(currentTerm, courseDocs);
  const schedules = buildSchedules(users, currentTerm, offerings, templates);
  prepareSprint2Schedules({ users, offerings, schedules });
  countSeats(offerings, schedules);
  await CourseOffering.insertMany(offerings.map(({ courseType: _courseType, ...o }) => o));
  await ScheduleTemplate.insertMany(templates);
  await Schedule.insertMany(schedules);

  await seedPeopleProfiles(users);
  const recordCount = await seedCourseRecords(users, courseDocs);
  const transactionCount = await seedWallets(users);
  const notificationCount = await seedPreferencesAndNotifications(users, currentTerm, idByCode);

  const sprint2 = await seedSprint2({ users, term: currentTerm, offerings, schedules, courseDocs });
  const past = await seedPreviousTerm(users, terms[0], courseDocs);

  console.log('Adding the test.* scenario accounts…');
  const scenarios = await seedScenarios({ passwordHash: await bcrypt.hash(PASSWORD, 10) });

  console.table({
    users: 2 + advisors.length + normalStudents.length + advisingStudents.length,
    terms: terms.length,
    courses: courseDocs.length,
    offerings: offerings.length,
    templates: templates.length,
    schedules: schedules.length,
    courseRecords: recordCount,
    walletTransactions: transactionCount,
    notifications: notificationCount,
    ...sprint2,
    previousTermOfferings: past.offerings,
    previousTermSchedules: past.schedules,
    scenarioAccounts: scenarios.report.length,
  });
  let area = '';
  for (const row of scenarios.report) {
    if (row.area !== area) console.log(`\n${(area = row.area).toUpperCase()}`);
    console.log(`  ${row.email}\n      ${row.state}\n      → ${row.tests}`);
  }
  console.log(`\nFull slots: ${scenarios.fullSlots.join('; ') || 'none'}`);
  if (scenarios.clash) console.log(`Clashing draft: ${scenarios.clash.email} (${scenarios.clash.code} ${scenarios.clash.type} vs ${scenarios.clash.clashesWith})`);
  console.log(`\nEvery account's password: ${PASSWORD}   (all logins: CREDENTIALS.md)`);
  console.log(`Admin:       ${admin.email}`);
  console.log(`Coordinator: ${coordinator.email}`);
  console.log(`Advisor:     ${advisors[0].email}`);
  console.log(`Normal:      ${studentEmail(normalStudents[3].fullName)}`);
  console.log(`Advising:    ${studentEmail(advisingStudents[0].fullName)}`);
  if (scenarios.failures.length) {
    console.error(`\n${scenarios.failures.length} scenario group(s) failed: ${scenarios.failures.join(', ')}. Everything else was created.`);
    process.exitCode = 1;
  }
}

// Spring 2025/2026: published offerings and templates, plus the processed schedule every student
// above semester 1 had that term, so past terms, offering duplication and schedule history have data.
async function seedPreviousTerm(users, term, courseDocs) {
  const { offerings, templates } = buildTermTimetable(term, courseDocs);
  const templateFor = (major, semester, group) =>
    templates.find((t) => t.major === major && t.semester === semester && t.groupNumber === group);
  const processedAt = new Date('2026-02-12');
  const people = [
    ...normalStudents.map((s, i) => ({ ...s, user: users.normal[i], by: users.coordinator, role: 'coordinator' })),
    ...advisingStudents.map((s, i) => ({ ...s, advising: true, user: users.advising[i],
      by: users.advisors[s.previousAdvisor ?? s.advisor] ?? users.coordinator,
      role: users.advisors[s.previousAdvisor ?? s.advisor] ? 'advisor' : 'coordinator' })),
  ].filter((s) => s.semester > 1 && templateFor(s.major, s.semester - 1, s.group));

  const schedules = people.map((s) => {
    const template = templateFor(s.major, s.semester - 1, s.group);
    return {
      student: s.user._id, term: term._id, template: s.advising ? null : template._id,
      entries: template.entries, readyForReviewAt: processedAt, readyForReviewBy: s.by._id,
      processedAt, processedBy: s.by._id, lastUpdatedBy: s.by._id,
    };
  });
  countSeats(offerings, schedules);
  await CourseOffering.insertMany(offerings.map(({ courseType: _courseType, ...o }) => o));
  await ScheduleTemplate.insertMany(templates);
  await Schedule.insertMany(schedules);

  await ScheduleActivity.insertMany(people.filter((s) => s.advising).map((s, i) => ({
    student: s.user._id, term: term._id, action: 'processed', scheduleVersion: 1,
    performedBy: s.by._id, performedByRole: s.role, createdAt: new Date(processedAt.getTime() + i * 3_600_000),
  })));
  return { offerings: offerings.length, schedules: schedules.length };
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    if (err.errors) console.error(Object.values(err.errors).map((e) => `  - ${e.message}`).join('\n'));
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
