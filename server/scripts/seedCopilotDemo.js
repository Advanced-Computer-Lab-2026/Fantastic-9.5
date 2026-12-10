// Demo data for Schedule Copilot, ADD-ONLY (unlike `npm run seed`, it wipes nothing). Every record it makes
// belongs to a `copilotdemo.*` student account, so re-running it first removes its own previous data
// (giving back any seats their drafts took) and then builds it again.
//   Dry run (default, writes nothing):  cd server && npm run seed:copilot-demo
//   Apply:                              cd server && npm run seed:copilot-demo -- --yes
//   Remove the demo data only:          cd server && npm run seed:copilot-demo -- --remove
// Uses MONGO_URI from server/.env. Development databases only.
//
// It creates up to three advising students in the current term, all assigned to the first active Advisor
// (amr.talaat@guc.edu.eg when present):
//   - Layla (CS, semester 5, good standing): failed two published semester-3 courses that have several
//     groups with free seats, with ranked preferences and a free-text note. Copilot builds three options.
//   - Nour (CS, semester 4, probation): failed published courses whose hours exceed the reduced allowance,
//     so Copilot explains that no valid schedule exists.
//   - Karim (CS, semester 5, good standing): failed three courses and has NO preferences yet, to try the
//     student's "Describe in words" assistant from scratch and then build his schedule with Copilot.
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AdvisorAssignment } from '../src/models/AdvisorAssignment.js';
import { AdvisorProfile } from '../src/models/AdvisorProfile.js';
import { CopilotRun } from '../src/models/CopilotRun.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { Notification } from '../src/models/Notification.js';
import { Schedule } from '../src/models/Schedule.js';
import { SchedulingPreference } from '../src/models/SchedulingPreference.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { SLOT_TYPES } from '../src/constants/academicRules.js';
import { allowanceFor } from '../src/services/advisingSchedule.service.js';
import { findCurrentTerm } from '../src/services/scheduleWorkflow.service.js';

const PASSWORD = 'Password123!'; // same as every seeded account
const EMAIL_PREFIX = 'copilotdemo.';
const ID_PREFIX = '96'; // student IDs 96-901 to 96-903
const apply = process.argv.includes('--yes');
const removeOnly = process.argv.includes('--remove');
const GOOD_GRADES = ['A', 'A-', 'B+', 'B', 'A+'];
const emailPattern = new RegExp(`^${EMAIL_PREFIX.replace('.', '\\.')}`);

async function removeDemo() {
  const users = await User.find({ email: emailPattern }).select('_id').lean();
  const ids = users.map((user) => user._id);
  if (!ids.length) return 0;
  for (const schedule of await Schedule.find({ student: { $in: ids } }).lean()) {
    for (const entry of schedule.entries) {
      for (const type of SLOT_TYPES) {
        const slotId = entry[`${type}Slot`];
        if (!slotId) continue;
        await CourseOffering.updateOne({ _id: entry.offering }, { $inc: { 'slots.$[s].assignedCount': -1 } },
          { arrayFilters: [{ 's._id': slotId, 's.assignedCount': { $gt: 0 } }] });
      }
    }
  }
  await Promise.all([
    Schedule.deleteMany({ student: { $in: ids } }),
    CopilotRun.deleteMany({ student: { $in: ids } }),
    SchedulingPreference.deleteMany({ student: { $in: ids } }),
    CourseRecord.deleteMany({ student: { $in: ids } }),
    AdvisorAssignment.deleteMany({ student: { $in: ids } }),
    Notification.deleteMany({ recipient: { $in: ids } }),
    StudentProfile.deleteMany({ user: { $in: ids } }),
  ]);
  await User.deleteMany({ _id: { $in: ids } });
  return ids.length;
}

const semesterOf = (course, major) => course.curriculum?.find((item) => item.major === major)?.semester ?? null;
const freeGroups = (offering, type) => offering.slots.filter((slot) => slot.type === type && slot.capacity > slot.assignedCount).length;

// Year and sitting a course of `semester` was taken in, counting back from the current term.
function sittingFor(term, semester, currentSemester) {
  const startYear = Number(term.academicYear.slice(0, 4)) - Math.ceil((currentSemester - semester) / 2);
  return { academicYear: `${startYear}/${startYear + 1}`, sitting: semester % 2 ? 'winter' : 'spring' };
}

// Passed records for every curriculum course up to `lastSemester`, except failed ones and courses that need them.
function passedRecords(courses, major, lastSemester, failedIds) {
  const blocked = new Set(failedIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const course of courses) {
      const id = String(course._id);
      if (!blocked.has(id) && (course.prerequisites ?? []).some((item) => blocked.has(String(item)))) { blocked.add(id); changed = true; }
    }
  }
  return courses.filter((course) => {
    const semester = semesterOf(course, major);
    return semester && semester <= lastSemester && !blocked.has(String(course._id));
  });
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const { name, host } = mongoose.connection;
  console.log(`${removeOnly ? 'REMOVING demo data from' : apply ? 'APPLYING to' : 'DRY RUN against'} database "${name}" on ${host}`);
  if (removeOnly) { console.log(`Removed ${await removeDemo()} copilotdemo.* account(s) and their records.`); return; }
  if (apply) {
    const removed = await removeDemo();
    if (removed) console.log(`Removed the previous demo (${removed} accounts).`);
  }

  const term = await findCurrentTerm();
  if (!term) throw new Error('No academic term exists.');
  const coordinator = await User.findOne({ role: 'coordinator', isActive: true }).lean();
  const preferred = await User.findOne({ email: 'amr.talaat@guc.edu.eg', isActive: true }).lean();
  const advisorProfile = await AdvisorProfile.findOne({ removedAt: null, ...(preferred ? { user: preferred._id } : {}) }).lean()
    ?? await AdvisorProfile.findOne({ removedAt: null }).lean();
  const advisor = advisorProfile && await User.findOne({ _id: advisorProfile.user, isActive: true }).lean();
  if (!coordinator || !advisor) throw new Error('Need an active Coordinator and an active Advisor in the advising system.');

  const courses = await Course.find({}).lean();
  const offerings = (await CourseOffering.find({ term: term._id, isPublished: true }).populate('course').lean())
    .filter((offering) => offering.course?.offeringSeasons?.includes(term.season));
  const offeredFor = (major, maxSemester) => offerings.filter((offering) => offering.eligibleGroups
    .some((group) => group.major === major && group.semester <= maxSemester));

  // Layla: two failed semester-3 courses with at least two groups with free seats for each required type.
  const laylaFailed = offeredFor('CS', 3)
    .filter((offering) => semesterOf(offering.course, 'CS') === 3)
    .filter((offering) => SLOT_TYPES.filter((type) => offering.slots.some((slot) => slot.type === type))
      .every((type) => type === 'lecture' ? freeGroups(offering, type) >= 1 : freeGroups(offering, type) >= 2))
    .sort((a, b) => b.slots.length - a.slots.length || a.course.code.localeCompare(b.course.code))
    .slice(0, 2);
  if (laylaFailed.length < 2) throw new Error('Need two published semester-3 CS courses with several free groups in the current term.');

  // Nour: failed courses without prerequisites, largest first, until their hours pass the probation allowance.
  const nourAllowance = allowanceFor({ currentSemester: 4, academicStanding: 'probation' }).allowedHours;
  const nourFailed = [];
  for (const offering of offeredFor('CS', 4).filter((item) => !(item.course.prerequisites ?? []).length)
    .sort((a, b) => b.course.creditHours - a.course.creditHours || a.course.code.localeCompare(b.course.code))) {
    if (nourFailed.reduce((total, item) => total + item.course.creditHours, 0) > nourAllowance) break;
    nourFailed.push(offering);
  }
  const nourHours = nourFailed.reduce((total, item) => total + item.course.creditHours, 0);
  // Karim: three failed semester-3/4 courses with free groups, none a prerequisite of another.
  const hasFreeGroups = (offering) => SLOT_TYPES.filter((type) => offering.slots.some((slot) => slot.type === type))
    .every((type) => type === 'lecture' ? freeGroups(offering, type) >= 1 : freeGroups(offering, type) >= 2);
  const karimFailed = [];
  for (const offering of offeredFor('CS', 4).filter((item) => [3, 4].includes(semesterOf(item.course, 'CS')) && hasFreeGroups(item))
    .sort((a, b) => b.slots.length - a.slots.length || a.course.code.localeCompare(b.course.code))) {
    const related = karimFailed.some((item) => (item.course.prerequisites ?? []).map(String).includes(String(offering.course._id))
      || (offering.course.prerequisites ?? []).map(String).includes(String(item.course._id)));
    if (!related) karimFailed.push(offering);
    if (karimFailed.length === 3) break;
  }
  const plans = [{
    slug: 'layla', fullName: 'Layla Mansour', semester: 5, standing: 'good', gpa: 2.1, failed: laylaFailed,
  }];
  if (nourHours > nourAllowance) {
    plans.push({ slug: 'nour', fullName: 'Nour Adel', semester: 4, standing: 'probation', gpa: 3.9, failed: nourFailed });
  } else {
    console.log(`Skipping Nour: the published courses only add up to ${nourHours} h, not more than the ${nourAllowance} h allowance.`);
  }
  if (karimFailed.length === 3) {
    plans.push({ slug: 'karim', fullName: 'Karim Fawzy', semester: 5, standing: 'good', gpa: 2.6, failed: karimFailed });
  } else {
    console.log('Skipping Karim: fewer than three suitable published courses.');
  }

  for (const plan of plans) {
    console.log(`\n${plan.fullName} (${EMAIL_PREFIX}${plan.slug}@student.guc.edu.eg), CS semester ${plan.semester}, ${plan.standing}`);
    console.log(`  failed: ${plan.failed.map((item) => `${item.course.code} (${item.course.creditHours} h)`).join(', ')}`);
  }
  if (!apply) { console.log('\nDry run only. Re-run with --yes to create these accounts.'); return; }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  let serial = 900;
  for (const plan of plans) {
    serial += 1;
    const studentId = `${ID_PREFIX}-${serial}`;
    if (await StudentProfile.exists({ studentId })) throw new Error(`Student ID ${studentId} is already used by another account.`);
    const user = await User.create({ fullName: plan.fullName, email: `${EMAIL_PREFIX}${plan.slug}@student.guc.edu.eg`, role: 'student', passwordHash });
    await StudentProfile.create({ user: user._id, studentId, studentType: 'advising',
      advisingReason: plan.standing === 'probation' ? 'probation' : 'failedOrUnattended', major: 'CS',
      currentSemester: plan.semester, academicStanding: plan.standing, gpa: plan.gpa, currentAdvisor: advisor._id });
    await AdvisorAssignment.create({ student: user._id, advisor: advisor._id, assignedBy: coordinator._id });

    const failedIds = plan.failed.map((offering) => String(offering.course._id));
    const passed = passedRecords(courses, 'CS', plan.semester - 1, failedIds);
    await CourseRecord.insertMany([
      ...passed.map((course, index) => ({ student: user._id, course: course._id, status: 'passed',
        grade: GOOD_GRADES[index % GOOD_GRADES.length], ...sittingFor(term, semesterOf(course, 'CS'), plan.semester) })),
      ...plan.failed.map((offering) => ({ student: user._id, course: offering.course._id, status: 'failed', grade: 'F',
        ...sittingFor(term, semesterOf(offering.course, 'CS') ?? plan.semester - 1, plan.semester) })),
    ]);

    if (plan.slug === 'layla') {
      const [first] = plan.failed;
      const tutorial = first.slots.find((slot) => slot.type === 'tutorial' && slot.groupNumber === 2) ? 2 : 1;
      // A day off the failed courses' lectures leave free, so the top preference can actually be met.
      const lectureDays = new Set(plan.failed.flatMap((offering) => offering.slots.filter((slot) => slot.type === 'lecture')
        .flatMap((slot) => slot.sessions.map((session) => session.day))));
      const dayOff = ['thursday', 'saturday', 'wednesday', 'sunday', 'monday'].find((day) => !lectureDays.has(day)) ?? 'thursday';
      await SchedulingPreference.create({
        student: user._id, term: term._id,
        items: [
          { kind: 'dayOff', day: dayOff },
          { kind: 'avoidedTimeRange', day: 'tuesday', startMinute: 8 * 60, endMinute: 12 * 60 },
          { kind: 'preferredGroup', course: first.course._id, groupNumber: tutorial },
        ],
        note: 'I work at a café on Tuesday mornings, so please keep those free. I would also rather finish by 4pm on most days because of the commute.',
      });
    }
    console.log(`Created ${plan.fullName} (${studentId}).`);
  }
  console.log(`\nLog in as ${advisor.email} (password ${PASSWORD}) → Student directory → the student → Schedule builder → Copilot.`);
}

main()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
