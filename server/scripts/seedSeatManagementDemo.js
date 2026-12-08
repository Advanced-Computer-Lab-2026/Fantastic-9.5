// Demo data for group waitlists and graduation-priority seating, ADD-ONLY (unlike `npm run seed`, it
// wipes nothing). Every record it makes belongs to a `seatdemo.*` student account, so re-running it
// first removes its own previous data (giving back the seats it took) and then builds it again.
//   Dry run (default, writes nothing):  cd server && node scripts/seedSeatManagementDemo.js
//   Apply:                              cd server && node scripts/seedSeatManagementDemo.js --yes
//   Remove the demo data only:          cd server && node scripts/seedSeatManagementDemo.js --remove
// Uses MONGO_URI from server/.env. Development databases only.
//
// It picks a published tutorial or lab group T in the current term with 2–30 free seats (fewest first), another group
// A of the same course and type with free seats that doesn't overlap T, and fills T with demo students:
//   - one graduation-priority student (accepted plan) already enrolled in T, who got the seat through
//     an earlier Coordinator move (so History has a row);
//   - advising students who don't need the course, so the Coordinator can move one to A (and, when a
//     group overlapping A exists, one who can only be removed from the course).
// Then T's waitlist, in join order: a priority student whose timetable clashes with T (shown as
// "Can't take seat"), a priority student who fits (gets the next seat), and two students without priority.
// Finally a student account to try the student screens: T is full, A is suggested, and a third group
// clashes with their timetable when one can be found.
// Seats are taken with the same conditional update the app uses (`assignedCount < capacity`).
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AdvisorAssignment } from '../src/models/AdvisorAssignment.js';
import { AdvisorProfile } from '../src/models/AdvisorProfile.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { GraduationPlan } from '../src/models/GraduationPlan.js';
import { Notification } from '../src/models/Notification.js';
import { Schedule } from '../src/models/Schedule.js';
import { SeatMove } from '../src/models/SeatMove.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { WaitlistEntry } from '../src/models/WaitlistEntry.js';
import { SLOT_TYPES } from '../src/constants/academicRules.js';
import { findCurrentTerm } from '../src/services/scheduleWorkflow.service.js';
import { sessionsOverlap } from '../src/utils/timetable.js';

const PASSWORD = 'Password123!'; // same as every seeded account
const EMAIL_PREFIX = 'seatdemo.';
const ID_PREFIX = '97'; // student IDs 97-901, 97-902, …
const MAX_FILL = 30;
const apply = process.argv.includes('--yes');
const removeOnly = process.argv.includes('--remove');
const FIRST = ['Omar', 'Salma', 'Nada', 'Mostafa', 'Farida', 'Hazem', 'Laila', 'Tarek', 'Yasmin', 'Adham', 'Rana', 'Seif', 'Habiba', 'Ziad', 'Malak'];
const LAST = ['Nabil', 'Gamal', 'Samir', 'Ezzat', 'Sherif', 'Ragab', 'Hamdy', 'Fouad', 'Wahba', 'Zaki', 'Badawi'];
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000);
const free = (slot) => slot.capacity - slot.assignedCount;
const overlaps = (a, b) => a.sessions.some((x) => b.sessions.some((y) => sessionsOverlap(x, y)));
const label = (offering, slot) => `${offering.course.code} ${slot.type} ${String(slot.groupNumber).padStart(2, '0')}`;

// ---------- Cleanup: everything owned by a seatdemo.* account ----------
async function removeDemo() {
  const users = await User.find({ email: new RegExp(`^${EMAIL_PREFIX.replace('.', '\\.')}`) }).select('_id').lean();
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
    WaitlistEntry.deleteMany({ student: { $in: ids } }),
    SeatMove.deleteMany({ $or: [{ student: { $in: ids } }, { beneficiary: { $in: ids } }] }),
    GraduationPlan.deleteMany({ student: { $in: ids } }),
    CourseRecord.deleteMany({ student: { $in: ids } }),
    AdvisorAssignment.deleteMany({ student: { $in: ids } }),
    Notification.deleteMany({ recipient: { $in: ids } }),
    StudentProfile.deleteMany({ user: { $in: ids } }),
  ]);
  await User.deleteMany({ _id: { $in: ids } });
  return ids.length;
}

// ---------- Choosing the groups ----------
async function finalSemesters() {
  const rows = await Course.aggregate([{ $unwind: '$curriculum' }, { $group: { _id: '$curriculum.major', semester: { $max: '$curriculum.semester' } } }]);
  return new Map(rows.map((row) => [row._id, row.semester]));
}

// A slot of another offering (not `except`) that overlaps `slot`, none of `avoid`, and still has a seat.
function overlappingSlot(offerings, except, slot, taken, avoid = []) {
  for (const offering of offerings) {
    if (String(offering._id) === String(except._id)) continue;
    for (const other of offering.slots) {
      if (free(other) - (taken.get(String(other._id)) ?? 0) >= 1 && overlaps(other, slot)
        && !avoid.some((item) => overlaps(other, item))) return { offering, slot: other };
    }
  }
  return null;
}

async function pickScenario(term) {
  const finals = await finalSemesters();
  const offerings = await CourseOffering.find({ term: term._id, isPublished: true })
    .populate('course', 'code name creditHours prerequisites offeringSeasons').lean();
  const usable = offerings.filter((offering) => offering.course && (offering.course.offeringSeasons ?? [term.season]).includes(term.season));
  let best = null;
  for (const offering of usable) {
    // Students below their major's final semester, so only the graduation plan decides priority.
    const group = offering.eligibleGroups.find((item) => finals.get(item.major) && item.semester < finals.get(item.major));
    if (!group) continue;
    for (const type of ['tutorial', 'lab']) {
      const slots = offering.slots.filter((slot) => slot.type === type && slot.sessions.length).sort((a, b) => a.groupNumber - b.groupNumber);
      for (const target of slots) {
        if (free(target) < 2 || free(target) > MAX_FILL) continue;
        const alternative = slots.find((slot) => slot !== target && free(slot) >= 2 && !overlaps(slot, target));
        if (!alternative) continue;
        const taken = new Map();
        const clashWithTarget = overlappingSlot(usable, offering, target, taken, [alternative]);
        if (clashWithTarget) taken.set(String(clashWithTarget.slot._id), 1);
        const third = slots.find((slot) => slot !== target && slot !== alternative);
        const clashWithThird = third ? overlappingSlot(usable, offering, third, taken, [target, alternative]) : null;
        if (clashWithThird) taken.set(String(clashWithThird.slot._id), (taken.get(String(clashWithThird.slot._id)) ?? 0) + 1);
        const clashWithAlternative = free(target) >= 3 ? overlappingSlot(usable, offering, alternative, taken, [target]) : null;
        const score = Number(Boolean(clashWithTarget)) * 4 + Number(Boolean(clashWithThird)) * 2 + Number(Boolean(clashWithAlternative));
        if (!best || score > best.score || (score === best.score && free(target) < free(best.target))) {
          best = { score, offering, type, target, alternative, third, clashWithTarget, clashWithThird, clashWithAlternative, group };
        }
      }
    }
  }
  return best;
}

// ---------- Writing ----------
async function takeSeat(offeringId, slot) {
  const result = await CourseOffering.updateOne({ _id: offeringId }, { $inc: { 'slots.$[s].assignedCount': 1 } },
    { arrayFilters: [{ 's._id': slot._id, 's.assignedCount': { $lt: slot.capacity } }] });
  if (result.modifiedCount !== 1) throw new Error(`No seat left in a group the demo needs (slot ${slot._id}). Re-run to pick another group.`);
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const { name, host } = mongoose.connection;
  const mode = removeOnly ? 'REMOVING demo data from' : apply ? 'APPLYING to' : 'DRY RUN against';
  console.log(`${mode} database "${name}" on ${host}`);

  if (removeOnly) { console.log(`Removed ${await removeDemo()} seatdemo.* account(s) and their records.`); return; }
  if (apply) {
    const removed = await removeDemo();
    if (removed) console.log(`Removed the previous demo (${removed} accounts).`);
  } else if (await User.exists({ email: new RegExp(`^${EMAIL_PREFIX.replace('.', '\\.')}`) })) {
    console.log('A previous demo exists; --yes removes it first (the plan below may differ once its seats are given back).');
  }

  const term = await findCurrentTerm();
  if (!term) throw new Error('No academic term exists.');
  const coordinator = await User.findOne({ role: 'coordinator', isActive: true }).lean();
  const advisorProfile = await AdvisorProfile.findOne({ removedAt: null }).lean();
  const advisor = advisorProfile && await User.findOne({ _id: advisorProfile.user, isActive: true }).lean();
  if (!coordinator || !advisor) throw new Error('Need an active Coordinator and an active Advisor in the advising system.');

  const scenario = await pickScenario(term);
  if (!scenario) throw new Error('No published tutorial or lab group with 2–30 free seats and a non-overlapping sibling group with free seats was found.');
  const { offering, type, target, alternative, third, clashWithTarget, clashWithThird, clashWithAlternative, group } = scenario;
  const field = `${type}Slot`;
  const fillers = free(target) - 1; // one seat goes to the earlier priority move
  const removable = fillers >= 2 && Boolean(clashWithAlternative);

  console.log('\nPlan:');
  console.log(`  Course          ${offering.course.code} · ${offering.course.name} (${term.academicYear} ${term.season}), students ${group.major} semester ${group.semester}`);
  console.log(`  Full group      ${label(offering, target)}: ${target.assignedCount}/${target.capacity} → ${target.capacity}/${target.capacity}`);
  console.log(`  Move target     ${label(offering, alternative)} (${free(alternative)} free)`);
  console.log(`  Enrolled demo   1 priority student (earlier move) + ${fillers} movable advising student(s)${removable ? `, one only removable (clashes with ${label(clashWithAlternative.offering, clashWithAlternative.slot)})` : ''}`);
  console.log(`  Waitlist        ${clashWithTarget ? `priority student blocked by ${label(clashWithTarget.offering, clashWithTarget.slot)}, ` : ''}priority student who fits, 2 without priority`);
  console.log(`  Student login   ${EMAIL_PREFIX}student@student.guc.edu.eg${clashWithThird ? ` (timetable clashes with ${label(offering, third)})` : ''}`);
  if (!apply) { console.log('\nNothing was written. Re-run with --yes to apply.'); return; }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const prerequisites = offering.course.prerequisites ?? [];
  const lastYear = `${Number(term.academicYear.slice(0, 4)) - 1}/${Number(term.academicYear.slice(0, 4))}`;
  let serial = 900;

  async function student(slug, fullName) {
    serial += 1;
    const studentId = `${ID_PREFIX}-${serial}`;
    if (await StudentProfile.exists({ studentId })) throw new Error(`Student ID ${studentId} is already used by another account.`);
    const user = await User.create({ fullName, email: `${EMAIL_PREFIX}${slug}@student.guc.edu.eg`, role: 'student', passwordHash });
    await StudentProfile.create({ user: user._id, studentId, studentType: 'advising', advisingReason: 'failedOrUnattended',
      major: group.major, currentSemester: group.semester, academicStanding: 'good', currentAdvisor: advisor._id });
    await AdvisorAssignment.create({ student: user._id, advisor: advisor._id, assignedBy: coordinator._id });
    if (prerequisites.length) {
      await CourseRecord.insertMany(prerequisites.map((course) => ({ student: user._id, course, academicYear: lastYear, sitting: 'spring', status: 'passed', grade: 'B+' })));
    }
    return user;
  }
  // A draft schedule with the given { offering, slot } placements, each seat taken atomically.
  async function schedule(user, placements) {
    const entries = [];
    for (const { offering: item, slot } of placements) {
      let entry = entries.find((existing) => String(existing.offering) === String(item._id));
      if (!entry) { entry = { offering: item._id }; entries.push(entry); }
      entry[`${slot.type}Slot`] = slot._id;
    }
    await Schedule.create({ student: user._id, term: term._id, entries, lastUpdatedBy: advisor._id });
    for (const { offering: item, slot } of placements) await takeSeat(item._id, slot);
  }
  async function acceptedPlan(user) {
    const decidedAt = minutesAgo(60 * 24 * 7);
    const note = 'Plan covers every remaining course; accepted.';
    await GraduationPlan.create({ student: user._id, createdBy: advisor._id,
      terms: [{ academicYear: term.academicYear, season: term.season, courses: [offering.course._id] }],
      submittedAt: minutesAgo(60 * 24 * 8), decision: 'accepted', decisionNote: note, decidedBy: coordinator._id, decidedAt,
      decisionHistory: [{ decision: 'accepted', note, decidedBy: coordinator._id, decidedAt }] });
  }
  async function waiting(user, minutes, extra = {}) {
    const entry = await WaitlistEntry.create({ student: user._id, term: term._id, offering: offering._id, slotType: type, slot: target._id, ...extra });
    // Join times spread over the last hour, so the queue order is visible.
    await WaitlistEntry.updateOne({ _id: entry._id }, { $set: { createdAt: minutesAgo(minutes) } }, { timestamps: false });
    return entry;
  }

  // `count` advising students enrolled only in T, created with bulk writes; T's seats are taken in one
  // conditional update that fails if the group no longer has that many seats.
  async function fillInBulk(count) {
    if (count <= 0) return;
    const people = Array.from({ length: count }, (_, index) => {
      serial += 1;
      return { _id: new mongoose.Types.ObjectId(), studentId: `${ID_PREFIX}-${serial}`, fullName: `Demo ${FIRST[index % FIRST.length]} ${LAST[(index * 7) % LAST.length]}`, n: index + 1 };
    });
    if (await StudentProfile.exists({ studentId: { $in: people.map((item) => item.studentId) } })) throw new Error('A demo student ID is already used by another account.');
    await User.insertMany(people.map((item) => ({ _id: item._id, fullName: item.fullName, email: `${EMAIL_PREFIX}movable.${item.n}@student.guc.edu.eg`, role: 'student', passwordHash })));
    await StudentProfile.insertMany(people.map((item) => ({ user: item._id, studentId: item.studentId, studentType: 'advising', advisingReason: 'failedOrUnattended',
      major: group.major, currentSemester: group.semester, academicStanding: 'good', currentAdvisor: advisor._id })));
    await AdvisorAssignment.insertMany(people.map((item) => ({ student: item._id, advisor: advisor._id, assignedBy: coordinator._id })));
    if (prerequisites.length) {
      await CourseRecord.insertMany(people.flatMap((item) => prerequisites.map((course) => ({ student: item._id, course, academicYear: lastYear, sitting: 'spring', status: 'passed', grade: 'B' }))));
    }
    await Schedule.insertMany(people.map((item) => ({ student: item._id, term: term._id, entries: [{ offering: offering._id, [field]: target._id }], lastUpdatedBy: advisor._id })));
    const result = await CourseOffering.updateOne({ _id: offering._id }, { $inc: { 'slots.$[s].assignedCount': count } },
      { arrayFilters: [{ 's._id': target._id, 's.assignedCount': { $lte: target.capacity - count } }] });
    if (result.modifiedCount !== 1) throw new Error(`${label(offering, target)} no longer has ${count} free seats. Re-run to pick another group.`);
  }

  const here = { offering, slot: target };
  try {
    // Enrolled: a priority student who got the seat through an earlier move, and the movable students.
    const earlier = await student('priority.enrolled', 'Demo Hana Fathy');
    await acceptedPlan(earlier);
    await schedule(earlier, [here]);
    const movedOut = await student('moved.earlier', 'Demo Youssef Adel');
    await schedule(movedOut, [{ offering, slot: alternative }]);
    const earlierEntry = await waiting(earlier, 60 * 24 * 3, { status: 'enrolled', statusChangedAt: minutesAgo(60 * 24 * 2) });
    const move = await SeatMove.create({ term: term._id, offering: offering._id, slotType: type, action: 'moved', student: movedOut._id,
      fromSlot: target._id, fromGroupNumber: target.groupNumber, toSlot: alternative._id, toGroupNumber: alternative.groupNumber,
      beneficiary: earlier._id, waitlistEntry: earlierEntry._id, performedBy: coordinator._id,
      reason: `${offering.course.code} is on Hana's accepted graduation plan for this term and this was the only group that fit.` });
    await WaitlistEntry.updateOne({ _id: earlierEntry._id }, { $set: { priorityMove: move._id } });
    await SeatMove.updateOne({ _id: move._id }, { $set: { createdAt: minutesAgo(60 * 24 * 2) } }, { timestamps: false });

    // The one who can only be removed is made singly; the rest of the group is filled in bulk.
    let bulk = fillers;
    if (removable) {
      await schedule(await student('movable.removal', 'Demo Karim Lotfy'), [here, clashWithAlternative]);
      bulk -= 1;
    }
    await fillInBulk(bulk);

    // The waitlist, in join order.
    if (clashWithTarget) {
      const blocked = await student('priority.clash', 'Demo Sara Mostafa');
      await acceptedPlan(blocked);
      await schedule(blocked, [clashWithTarget]);
      await waiting(blocked, 55);
    }
    const next = await student('priority.ready', 'Demo Nour Ahmed');
    await acceptedPlan(next);
    await waiting(next, 45);
    const skipped = await student('waiting.1', 'Demo Ali Youssef');
    await waiting(skipped, 30, { lastSkippedAt: minutesAgo(20), lastSkipReason: 'creditHours',
      lastSkipMessage: `Adding ${offering.course.code} would take you over your allowed credit hours.` });
    await waiting(await student('waiting.2', 'Demo Mai Hassan'), 15);

    // The student who tries the request screens: not in the course, with a past (left) waitlist place.
    const viewer = await student('student', 'Demo Zeina Farouk');
    if (clashWithThird) await schedule(viewer, [clashWithThird]);
    await waiting(viewer, 60 * 24 * 5, { status: 'left', statusChangedAt: minutesAgo(60 * 24 * 4) });

    console.log('\nDone. Password for every account: ' + PASSWORD);
    console.log(`  Coordinator     ${coordinator.email} → Seat management → Needs a seat → ${label(offering, target)}`);
    console.log(`  Student         ${EMAIL_PREFIX}student@student.guc.edu.eg → Waitlists → ${offering.course.code} → ${type}`);
    console.log(`  Priority (next) ${EMAIL_PREFIX}priority.ready@student.guc.edu.eg → Waitlists → My waitlists`);
    console.log('Remove it all with --remove.');
  } catch (error) {
    console.error('Failed, removing what was written:', error.message);
    await removeDemo();
    process.exitCode = 1;
  }
}

try { await main(); } catch (error) { console.error(error.message); process.exitCode = 1; } finally { await mongoose.disconnect(); }
