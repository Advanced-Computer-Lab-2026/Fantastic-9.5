// Scenario accounts: one `test.*` account per state you would otherwise have to click your way to.
// Called by index.js (`npm run seed`) after the base data exists; not run on its own.
//
// Requests, approvals, payments, plans and swaps go through the app's own services, so each
// scenario holds exactly the data (and notifications) the real UI would have produced.
// index.js turns email off before calling this, so nothing is sent.
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { AdvisorAssignment } from '../models/AdvisorAssignment.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ScheduleTemplate } from '../models/ScheduleTemplate.js';
import { Schedule } from '../models/Schedule.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Notification } from '../models/Notification.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { ProbationSemester } from '../models/ProbationSemester.js';
import { findCurrentTerm } from '../services/scheduleWorkflow.service.js';
import * as lifecycle from '../services/advisingLifecycle.service.js';
import * as slotChange from '../services/slotChange.service.js';
import * as studentSlot from '../services/studentSlotRequest.service.js';
import * as removal from '../services/mandatoryRemoval.service.js';
import * as extraHours from '../services/extraHours.service.js';
import * as settlement from '../services/extraHoursSettlement.service.js';
import * as payment from '../services/extraHoursPayment.service.js';
import * as installment from '../services/extraHoursInstallment.service.js';
import * as finance from '../services/extraHoursFinance.service.js';
import * as exitExam from '../services/exitExam.service.js';
import * as plans from '../services/graduationPlan.service.js';
import { suggestPlan } from '../services/graduationPlanSuggestion.service.js';
import * as swaps from '../services/swapRequest.service.js';
import { completeSwapRequest } from '../services/swapCompletion.service.js';
import { getSwapCandidates } from '../services/swapCandidates.service.js';
import { saveMyPreferences } from '../services/preference.service.js';
import { assignedMeetings, clashesFor } from '../utils/timetable.js';

const PREFIX = 'test.';
const STUDENT_DOMAIN = '@student.guc.edu.eg';
const STAFF_DOMAIN = '@guc.edu.eg';
const GOOD_GRADES = ['A', 'A-', 'B+', 'B', 'A+'];
const WEAK_GRADES = ['C', 'C-', 'D', 'C+', 'D'];
const newId = () => new mongoose.Types.ObjectId();
const seasonOf = (semester) => (semester % 2 === 1 ? 'winter' : 'spring');
const actorOf = (user) => ({ id: String(user._id), role: user.role, email: user.email, fullName: user.fullName });


// ─────────────────────────────── Cleanup ───────────────────────────────

async function seatChange(entries, delta) {
  for (const entry of entries) {
    for (const slotId of [entry.lectureSlot, entry.tutorialSlot, entry.labSlot].filter(Boolean)) {
      const guard = delta < 0 ? { assignedCount: { $gte: -delta } } : {};
      await CourseOffering.updateOne(
        { _id: entry.offering, slots: { $elemMatch: { _id: slotId, ...guard } } },
        { $inc: { 'slots.$.assignedCount': delta } },
      );
    }
  }
}

// ─────────────────────────────── Building blocks ───────────────────────────────

const ctx = { advisorOf: new Map() }; // filled in seedScenarios(): term, previousTerm, courses, coordinator, admin, advisor(s), passwordHash
let nextStudentNumber = 1;
let rotation = 0;

// Advising students alternate between test.advisor and the base advisors, so directories, reports
// and filters show work by several advisors. Every other one belongs to test.advisor.
function nextAdvisor() {
  const pool = ctx.baseAdvisors;
  if (!pool?.length) return ctx.advisor;
  const index = rotation++;
  return index % 2 === 0 ? ctx.advisor : pool[(index >> 1) % pool.length];
}
async function makeUser(slug, fullName, role, { isActive = true } = {}) {
  const email = `${PREFIX}${slug}${role === 'student' ? STUDENT_DOMAIN : STAFF_DOMAIN}`;
  return (await User.create({ fullName, email, role, passwordHash: ctx.passwordHash, isActive })).toObject();
}

const mandatoryFor = (major, semester) => ctx.courses.filter((c) => c.type !== 'elective'
  && c.curriculum.some((p) => p.major === major && p.semester === semester));

// Passed courses for every earlier semester and `current` records for this one, like the main seed.
// `fail` lists [semester, courseIndex, kind]: kind 'failed' (one F), 'failedTwice' (F, then F in
// makeup1) or 'unattended'.
async function history(user, { major, semester, standing = 'good', fail = [], current = true }) {
  const yearStart = Number(ctx.term.academicYear.slice(0, 4));
  const grades = standing === 'probation' ? WEAK_GRADES : GOOD_GRADES;
  const rows = [];
  for (let sem = 1; sem < semester; sem++) {
    const start = yearStart - Math.ceil((semester - sem) / 2);
    const academicYear = `${start}/${start + 1}`;
    mandatoryFor(major, sem).forEach((course, index) => {
      const base = { student: user._id, course: course._id, academicYear, sitting: seasonOf(sem) };
      const kind = fail.find(([s, i]) => s === sem && i === index)?.[2];
      if (kind === 'unattended') rows.push({ ...base, status: 'unattended' });
      else if (kind === 'failed') rows.push({ ...base, status: 'failed', grade: 'F' });
      else if (kind === 'failedTwice') {
        rows.push({ ...base, status: 'failed', grade: 'F' }, { ...base, sitting: 'makeup1', status: 'failed', grade: 'F' });
      } else rows.push({ ...base, status: 'passed', grade: grades[(sem + index) % grades.length] });
    });
  }
  if (current) {
    for (const course of mandatoryFor(major, semester)) {
      rows.push({ student: user._id, course: course._id, academicYear: ctx.term.academicYear, sitting: ctx.term.season, status: 'current' });
    }
  }
  await CourseRecord.insertMany(rows);
}

async function template(major, semester, group) {
  const found = await ScheduleTemplate.findOne({ term: ctx.term._id, major, semester, groupNumber: group }).lean();
  if (!found) throw new Error(`No ${major} semester ${semester} group ${group} template in the current term. Run npm run seed first.`);
  return found;
}

async function insertSchedule(student, entries, fields) {
  const plain = entries.map(({ offering, lectureSlot, tutorialSlot, labSlot }) => ({ offering, lectureSlot, tutorialSlot, labSlot }));
  await seatChange(plain, +1);
  return (await Schedule.create({ student: student._id, term: ctx.term._id, entries: plain, ...fields })).toObject();
}

async function normalStudent(slug, fullName, { major, semester, group, gpa = 2.0, isActive = true, assigned = true }) {
  const user = await makeUser(slug, fullName, 'student', { isActive });
  await StudentProfile.create({ user: user._id, studentId: `99-${nextStudentNumber++}`, studentType: 'normal',
    major, currentSemester: semester, studyGroup: assigned ? group : undefined, academicStanding: 'good', gpa });
  await history(user, { major, semester, current: assigned });
  if (assigned) {
    const t = await template(major, semester, group);
    await insertSchedule(user, t.entries, { template: t._id, processedAt: new Date(), processedBy: ctx.coordinator._id,
      lastUpdatedBy: ctx.coordinator._id });
  }
  return user;
}

async function advisingStudent(slug, fullName, {
  major = 'CS', semester, group = 1, standing = 'good', gpa, reason = 'transfer', advisor = nextAdvisor(),
  fail = [], enrollmentStatus = 'active', walletEgp = 0,
}) {
  const user = await makeUser(slug, fullName, 'student');
  await StudentProfile.create({ user: user._id, studentId: `99-${nextStudentNumber++}`, studentType: 'advising',
    major, currentSemester: semester, studyGroup: group, academicStanding: standing,
    gpa: gpa ?? (standing === 'probation' ? 3.9 : 2.0), advisingReason: reason,
    currentAdvisor: advisor?._id ?? null, enrollmentStatus });
  if (advisor) await AdvisorAssignment.create({ student: user._id, advisor: advisor._id, assignedBy: ctx.coordinator._id });
  await history(user, { major, semester, standing, fail, current: enrollmentStatus === 'active' });
  const wallet = await Wallet.create({ student: user._id, balance: 0 });
  if (walletEgp) {
    const amount = walletEgp * 100;
    await Wallet.updateOne({ _id: wallet._id }, { $inc: { balance: amount } });
    await WalletTransaction.create({ wallet: wallet._id, type: 'refundCredit', amount, balanceAfter: amount });
  }
  if (advisor) ctx.advisorOf.set(String(user._id), advisor);
  return { user, major, semester, group, advisor };
}

// A draft built from the student's major/semester template, so it is complete and clash-free.
async function draft(student, { half = false, dropTutorial = false } = {}) {
  const t = await template(student.major, student.semester, student.group);
  let entries = t.entries.map((e) => ({ ...e }));
  if (half) entries = entries.slice(0, Math.ceil(entries.length / 2));
  if (dropTutorial) {
    const withTutorial = entries.find((e) => e.tutorialSlot);
    if (withTutorial) delete withTutorial.tutorialSlot;
  }
  return insertSchedule(student.user, entries, { template: null, lastUpdatedBy: student.advisor._id });
}

const versionOf = async (user) => (await Schedule.findOne({ student: user._id, term: ctx.term._id }).select('__v').lean()).__v ?? 0;
const advisorActor = (student) => actorOf(student.advisor);
const coordinatorActor = () => actorOf(ctx.coordinator);

async function readyForReview(student) {
  await lifecycle.markReadyForReview(String(student.user._id), await versionOf(student.user), advisorActor(student));
}
async function processed(student) {
  if (!(await Schedule.exists({ student: student.user._id, readyForReviewAt: { $ne: null } }))) await readyForReview(student);
  await lifecycle.processSchedule(String(student.user._id), await versionOf(student.user), advisorActor(student));
}

// Electives the student may take now and that are not in their schedule yet (#83).
async function requestableElectives(student, count = 1) {
  const schedule = await Schedule.findOne({ student: student.user._id, term: ctx.term._id }).lean();
  const inSchedule = new Set((schedule?.entries ?? []).map((e) => String(e.offering)));
  const offerings = await CourseOffering.find({ term: ctx.term._id, isPublished: true,
    eligibleGroups: { $elemMatch: { major: student.major, semester: { $lte: student.semester } } } })
    .populate('course', 'type creditHours offeringSeasons prerequisites').lean();
  const passed = new Set((await CourseRecord.find({ student: student.user._id, status: 'passed' }).select('course').lean())
    .map((r) => String(r.course)));
  const picks = offerings.filter((o) => o.course?.type === 'elective' && !inSchedule.has(String(o._id))
    && o.course.offeringSeasons.includes(ctx.term.season)
    && (o.course.prerequisites ?? []).every((id) => passed.has(String(id))))
    .sort((a, b) => a.course.creditHours - b.course.creditHours);
  if (picks.length < count) throw new Error(`Only ${picks.length} requestable elective(s) for ${student.user.email}`);
  return picks.slice(0, count).map((o) => String(o.course._id));
}

async function extraRequest(student, { decision, note } = {}) {
  const courseIds = await requestableElectives(student);
  const request = await extraHours.requestExtraHours(String(student.user._id), { termId: String(ctx.term._id), courseIds }, advisorActor(student));
  if (decision) {
    await extraHours.decideExtraHoursRequest(String(request._id), { decision,
      decisionNote: note ?? (decision === 'approved' ? 'Approved: the student is in good standing.' : 'Rejected: the hours are not needed this term.') },
    coordinatorActor());
  }
  return ExtraHoursRequest.findById(request._id).lean();
}

async function choose(student, request, settlementOption) {
  await settlement.confirmSettlementChoice(String(request._id), { settlementOption, expectedVersion: request.__v ?? 0 }, actorOf(student.user));
  return ExtraHoursRequest.findById(request._id).lean();
}

async function payByWallet(student, request) {
  const chosen = await choose(student, request, 'payNow');
  await payment.startPayment(String(chosen._id), { method: 'wallet', expectedVersion: chosen.__v ?? 0 }, actorOf(student.user));
}

async function defer(student, request) {
  const chosen = await choose(student, request, 'deferred');
  const options = await installment.getInstallmentOptions(String(chosen._id), actorOf(student.user));
  const dueDate = options.installment?.dueDate ?? options.nextInstallment?.dueDate ?? process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE;
  await installment.confirmInstallment(String(chosen._id), { expectedVersion: chosen.__v ?? 0, expectedDueDate: dueDate }, actorOf(student.user));
}

// The Stripe sandbox is not called from a seed: the failed checkout is recorded the way the
// webhook would leave it (pending attempt locked the request, then the checkout failed).
async function failedGatewayAttempt(student, request) {
  const chosen = await choose(student, request, 'payNow');
  await ExtraHoursRequest.updateOne({ _id: chosen._id }, { $inc: { __v: 1 } });
  await ExtraHoursPayment.create({ request: chosen._id, student: student.user._id, attempt: 1, method: 'gateway',
    amount: chosen.totalAmount, status: 'failed', completedAt: new Date() });
}

async function planTermsFor(student, { complete }) {
  const studentId = String(student.user._id);
  const suggestion = await suggestPlan(studentId, [], advisorActor(student));
  const terms = suggestion.terms.map((t) => ({ ...t, courses: [...t.courses] }));
  if (!complete) return terms.slice(0, 1).map((t) => ({ ...t, courses: t.courses.slice(0, 1) }));
  // Electives are the Advisor's choice, so the suggestion leaves them out; place the needed ones.
  const options = await plans.getPlanningOptions(studentId, advisorActor(student));
  const limit = new Map(options.terms.map((t) => [`${t.academicYear}:${t.season}`, t]));
  const hours = (courseIds) => courseIds.reduce((sum, id) => sum + (ctx.courseById.get(id)?.creditHours ?? 0), 0);
  let needed = options.electivesNeeded;
  for (const elective of options.electiveOptions) {
    if (!needed) break;
    const course = ctx.courseById.get(elective.id ?? elective._id ?? elective.courseId);
    if (!course) continue;
    const slot = options.terms.find((t) => course.offeringSeasons.includes(t.season)
      && (!t.publishedCourseIds || t.publishedCourseIds.includes(String(course._id))));
    if (!slot) continue;
    let target = terms.find((t) => t.academicYear === slot.academicYear && t.season === slot.season);
    if (!target) terms.push(target = { academicYear: slot.academicYear, season: slot.season, courses: [] });
    if (hours(target.courses) + course.creditHours > (limit.get(`${target.academicYear}:${target.season}`)?.creditLimit ?? 99)) continue;
    target.courses.push(String(course._id));
    needed--;
  }
  return terms;
}

async function createPlan(student, { complete = true } = {}) {
  const terms = await planTermsFor(student, { complete });
  const { plan } = await plans.createPlan(String(student.user._id), terms, advisorActor(student));
  return plan;
}
async function submitPlan(student) {
  const plan = await createPlan(student);
  await plans.submitPlan(plan.id, plan.version ?? 0, advisorActor(student));
  return GraduationPlan.findById(plan.id).lean();
}
async function decidePlan(plan, decision, responseNote) {
  await plans.decidePlan({ planId: String(plan._id), decision, responseNote, expectedVersion: plan.__v ?? 0 }, coordinatorActor());
}

async function requestExit(student) {
  const options = await exitExam.getExitExamOptions(String(student.user._id), advisorActor(student));
  if (!options.eligible) throw new Error(`Not eligible for an exit exam: ${options.message}`);
  await exitExam.requestExitExam({ student: String(student.user._id), course: options.course.id, reasonType: 'notOffered',
    reason: `${options.course.code} is not offered again before the student's planned graduation.` }, advisorActor(student));
  return ExitExamRequest.findOne({ student: student.user._id }).lean();
}
async function decideExit(request, decision) {
  await exitExam.decideExitExam({ requestId: String(request._id), decision, expectedVersion: request.__v ?? 0,
    responseNote: decision === 'approved' ? 'Approved: the course cannot be repeated in time.' : 'Rejected: the course runs again next Winter.' },
  coordinatorActor());
}

// Pending slot-change submissions for the components of the student's ready-for-review schedule
// that have an alternative group, in order.
async function slotTargets(student) {
  const schedule = await Schedule.findOne({ student: student.user._id, term: ctx.term._id }).lean();
  const offerings = new Map((await CourseOffering.find({ _id: { $in: schedule.entries.map((e) => e.offering) } }).lean())
    .map((o) => [String(o._id), o]));
  const meetings = assignedMeetings(schedule.entries, offerings);
  const targets = [];
  for (const entry of schedule.entries) {
    for (const type of ['tutorial', 'lab', 'lecture']) {
      const current = entry[`${type}Slot`];
      const others = offerings.get(String(entry.offering)).slots.filter((s) => s.type === type && String(s._id) !== String(current));
      if (!current || !others.length) continue;
      const rest = meetings.filter((m) => m.offering !== String(entry.offering) || m.type !== type);
      const replacement = others.find((s) => !clashesFor(s, rest).length) ?? others[0];
      targets.push({ offering: String(entry.offering), slotType: type, currentSlot: String(current),
        replacement: String(replacement._id), fits: !clashesFor(replacement, rest).length });
    }
  }
  // The first target is approved, which needs a replacement that fits the rest of the timetable.
  return targets.sort((a, b) => Number(b.fits) - Number(a.fits));
}
async function submitSlot(student, target, note) {
  return slotChange.submitChange(actorOf(student.user), { offering: target.offering, slotType: target.slotType,
    currentSlot: target.currentSlot, preferenceNote: note });
}

// ─────────────────────────────── Scenarios ───────────────────────────────

const report = []; // { area, email, state, tests }
function note(user, area, state, tests) {
  const advisor = ctx.advisorOf.get(String(user._id));
  report.push({ area, email: user.email, state: advisor ? `${state} (advisor: ${advisor.fullName})` : state, tests });
}

const scenarios = [
  // ── Staff ──
  ['Staff', async () => {
    ctx.advisor = await makeUser('advisor', 'Test Advisor', 'advisor');
    await AdvisorProfile.create({ user: ctx.advisor._id, addedAt: new Date() });
    note(ctx.advisor, 'Staff', 'Advisor of half the test.* advising students (the rest belong to the base advisors)', 'Advisor views: student list (#50-#53), drafts, requests, plans, exit exams');

    const removed = await makeUser('advisor.removed', 'Test Removed Advisor', 'advisor');
    await AdvisorProfile.create({ user: removed._id, addedAt: new Date('2025-09-01'), removedAt: new Date('2026-06-30') });
    note(removed, 'Staff', 'Advisor removed from the advising system', 'Coordinator adds them back (#11, #13)');

    const fresh = await makeUser('advisor.new', 'Test New Advisor', 'advisor');
    note(fresh, 'Staff', 'Advisor account never added to advising', 'Coordinator adds a new advisor (#11, #13)');

    const active = await makeUser('advisor.extra', 'Test Second Advisor', 'advisor');
    await AdvisorProfile.create({ user: active._id, addedAt: new Date() });
    note(active, 'Staff', 'Active advisor with no students', 'Coordinator removes an advisor (#12) / reassigns students to them (#14)');
  }],

  // ── Normal students: swaps (#34-#39), assignment (#30), accounts (#10) ──
  ['Whole-schedule swaps', async () => {
    const requester = await normalStudent('swap.requester', 'Test Swap Requester', { major: 'CS', semester: 3, group: 1 });
    await swaps.createSwapRequest({ groupNumbers: [2] }, actorOf(requester));
    note(requester, 'Swaps', 'CS sem 3 group 1, OPEN swap request for group 2', 'View own request (#38), withdraw it (#39)');

    const partner = await normalStudent('swap.partner', 'Test Swap Partner', { major: 'CS', semester: 3, group: 2 });
    const candidates = await getSwapCandidates(actorOf(partner));
    if (!candidates.requests.length) throw new Error('The swap partner cannot see the open request');
    note(partner, 'Swaps', 'CS sem 3 group 2, sees test.swap.requester\'s open request', 'Eligible open requests (#36), complete a swap (#37)');

    const fresh = await normalStudent('swap.new', 'Test Swap Newcomer', { major: 'CS', semester: 5, group: 1 });
    note(fresh, 'Swaps', 'CS sem 5 group 1, processed schedule, no requests', 'Eligible groups (#34), submit a request (#35), calendar sync (#116), print (#49)');

    const historyStudent = await normalStudent('swap.history', 'Test Swap History', { major: 'DMET', semester: 3, group: 1 });
    const historyPartner = await normalStudent('swap.history.partner', 'Test Swap History Partner', { major: 'DMET', semester: 3, group: 2 });
    await swaps.createSwapRequest({ groupNumbers: [2] }, actorOf(historyStudent));
    const open = await SwapRequest.findOne({ student: historyStudent._id, status: 'open' }).lean();
    await completeSwapRequest({ requestId: String(open._id) }, actorOf(historyPartner));
    await swaps.createSwapRequest({ groupNumbers: [1] }, actorOf(historyStudent));
    await swaps.withdrawSwapRequest(actorOf(historyStudent));
    if (ctx.previousTerm) {
      await SwapRequest.create({ student: historyStudent._id, term: ctx.previousTerm._id, currentGroupNumber: 1,
        desiredGroupNumbers: [2], status: 'expired', statusChangedAt: ctx.previousTerm.swapDeadline });
    }
    note(historyStudent, 'Swaps', 'DMET sem 3, completed + withdrawn + expired requests', 'Request history and statuses (#38), swap notifications (#117)');
    note(historyPartner, 'Swaps', 'Completed test.swap.history\'s request (moved groups)', 'Completed-swap view (#38), notifications (#117)');
  }],

  ['Normal-student accounts', async () => {
    const unassigned = await normalStudent('normal.unassigned', 'Test Unassigned Normal', { major: 'CS', semester: 1, group: 1, gpa: undefined, assigned: false });
    note(unassigned, 'Accounts', 'Normal student with no study group or schedule', 'Coordinator assigns a standard group (#30); "no schedule" states (#31, #34)');
    const inactive = await normalStudent('normal.deactivated', 'Test Deactivated Student', { major: 'CS', semester: 5, group: 2, isActive: false });
    note(inactive, 'Accounts', 'Deactivated account (cannot log in)', 'Admin activates it (#10); login blocked (#1); account-status filter (#8)');
  }],

  // ── Advising: schedule building lifecycle (#57-#82) ──
  ['Advising schedules', async () => {
    const fresh = await advisingStudent('adv.new', 'Test Advising New', { semester: 5, reason: 'transfer' });
    note(fresh.user, 'Schedules', 'CS sem 5, no draft, no preferences', 'Submit preferences (#57), create draft (#62), pick mandatory/eligible courses and slots (#63, #70-#78)');

    const partial = await advisingStudent('adv.draft', 'Test Advising Draft', { semester: 5, group: 2, reason: 'transfer' });
    await draft(partial, { half: true, dropTutorial: true });
    await saveMyPreferences({ term: String(ctx.term._id), expectedVersion: null, note: 'Mornings only, I work afternoons.', items: [
      { kind: 'dayOff', day: 'thursday' }, { kind: 'preferredTimeRange', startMinute: 495, endMinute: 795 }, { kind: 'avoidedDay', day: 'saturday' },
    ] }, actorOf(partial.user));
    note(partial.user, 'Schedules', 'Half-built draft, one course missing its tutorial, has preferences', 'Continue a saved draft (#74), validation issues (#79), credit-hour summary (#73), view preferences (#58)');

    const ready = await advisingStudent('adv.ready', 'Test Advising Ready', { major: 'DMET', semester: 3, reason: 'transfer' });
    await draft(ready);
    await readyForReview(ready);
    note(ready.user, 'Schedules', 'Complete draft, Ready for Student Review', 'Student requests a slot change (#40); advisor processes the schedule (#81)');

    const done = await advisingStudent('adv.processed', 'Test Advising Processed', { major: 'DMET', semester: 5, reason: 'transfer' });
    await draft(done);
    await processed(done);
    note(done.user, 'Schedules', 'Processed schedule', 'Reopen with a reason (#82), activity history (#123-#126), print (#49), calendar sync (#116)');

    const valid = await advisingStudent('adv.complete', 'Test Advising Complete Draft', { semester: 3, group: 2, reason: 'transfer' });
    await draft(valid);
    note(valid.user, 'Schedules', 'Complete, valid draft (not yet marked ready)', 'Mark Ready for Student Review (#80)');

    const bachelor = await advisingStudent('adv.bachelor', 'Test Advising Bachelor', { semester: 7, reason: 'transfer' });
    await insertSchedule(bachelor.user, [], { template: null, lastUpdatedBy: bachelor.advisor._id });
    note(bachelor.user, 'Schedules', 'CS sem 7, semesters 1-6 all passed, empty draft', 'Bachelor-project eligibility (#59) and adding it in Winter/Spring (#60)');
  }],

  ['Slot-change requests', async () => {
    const student = await advisingStudent('adv.slots', 'Test Advising Slot Changes', { semester: 3, reason: 'transfer' });
    await draft(student);
    await readyForReview(student);
    const targets = await slotTargets(student);
    if (targets.length < 5) throw new Error(`Only ${targets.length} slot components have alternatives`);
    const [toApprove, toReject, toWithdraw, ...pending] = targets;
    const approved = await submitSlot(student, toApprove, 'The tutorial clashes with my commute.');
    await slotChange.decide(approved.id, advisorActor(student), 'approved', toApprove.replacement, 'Approved, there is a free seat.');
    const rejected = await submitSlot(student, toReject, 'I prefer an earlier group.');
    await slotChange.decide(rejected.id, advisorActor(student), 'rejected', null, 'That group is needed for students with clashes.');
    const withdrawn = await submitSlot(student, toWithdraw, 'Changed my mind later.');
    await studentSlot.withdrawOwn(withdrawn.id, actorOf(student.user));
    await submitSlot(student, pending[0], 'I have a part-time job at this time.');
    await submitSlot(student, pending[1], 'Would like to be with my study partner.');
    note(student.user, 'Slot changes', '2 pending + approved + rejected + withdrawn requests', 'Student list/withdraw (#41, #42); staff list/search/filter/compare/decide (#43-#48)');
  }],

  ['Mandatory courses and removals', async () => {
    const student = await advisingStudent('adv.mandatory', 'Test Advising Mandatory', {
      semester: 7, reason: 'failedOrUnattended', fail: [[5, 0, 'failed'], [5, 1, 'failed'], [6, 0, 'unattended']],
    });
    await draft(student, { half: true });
    const context = await removal.getRemovalContext(String(student.user._id), advisorActor(student));
    const requestable = context.courses.map((course) => ({ course, reason: course.reasons.find((r) => r.allowed && r.value !== 'restrictedPair') }))
      .filter((item) => item.reason);
    if (requestable.length < 3) throw new Error(`Only ${requestable.length} mandatory courses can be requested for removal`);
    const submit = async ({ course, reason }) => {
      await removal.requestRemoval(String(student.user._id), { courseId: course.courseId, reasonType: reason.value,
        reason: `${reason.label}: confirmed with the student's transcript.` }, advisorActor(student));
      return MandatoryCourseRemovalRequest.findOne({ student: student.user._id, course: course.courseId, decision: null }).lean();
    };
    const decide = async (request, decision, decisionNote) => removal.decideRemoval(String(student.user._id), String(request._id),
      { decision, decisionNote, responseNote: decisionNote, expectedVersion: request.__v ?? 0 }, coordinatorActor());
    await decide(await submit(requestable[0]), 'approved', 'Approved after checking the transcript.');
    await decide(await submit(requestable[1]), 'rejected', 'Rejected: the course is still mandatory this term.');
    await submit(requestable[2]);
    note(student.user, 'Mandatory removal', '2 failed + 1 unattended course; removal requests approved, rejected and 1 pending', 'Mandatory candidates (#61, #63); request removal (#64); coordinator list/search/filter/decide (#65-#69)');

    const noRequests = await advisingStudent('adv.mandatory.fresh', 'Test Advising Mandatory Fresh', {
      major: 'DMET', semester: 5, reason: 'failedOrUnattended', fail: [[3, 0, 'failedTwice'], [4, 1, 'unattended']],
    });
    await draft(noRequests, { half: true });
    note(noRequests.user, 'Mandatory removal', 'Failed (incl. makeup) + unattended courses, no requests yet', 'Advisor submits a removal request (#64); reason eligibility (makeup1 vs makeup2)');
  }],

  // ── Extra hours (#83-#102) ──
  ['Extra hours', async () => {
    const opts = { semester: 9, reason: 'transfer' };
    const fresh = await advisingStudent('adv.extra.new', 'Test Extra Hours New', opts);
    await draft(fresh);
    note(fresh.user, 'Extra hours', 'CS sem 9 (graduating), draft schedule, no request', 'Advisor requests extra hours with pricing (#83)');

    const pending = await advisingStudent('adv.extra.pending', 'Test Extra Hours Pending', opts);
    await draft(pending);
    await extraRequest(pending);
    note(pending.user, 'Extra hours', 'Request awaiting the Coordinator', 'Coordinator list/search/filter/decide (#84-#87); advisor withdraws (#96)');

    const pendingTwo = await advisingStudent('adv.extra.pending2', 'Test Extra Hours Pending Two', opts);
    await draft(pendingTwo);
    await extraRequest(pendingTwo);
    const pendingThree = await advisingStudent('adv.extra.pending3', 'Test Extra Hours Pending Three', opts);
    await draft(pendingThree);
    await extraRequest(pendingThree);
    note(pendingTwo.user, 'Extra hours', 'Second request awaiting the Coordinator', 'Approve one, reject this one, withdraw the third (#87, #96)');
    note(pendingThree.user, 'Extra hours', 'Third request awaiting the Coordinator', 'Advisor withdraws a pending request (#96)');

    const approved = await advisingStudent('adv.extra.approved', 'Test Extra Hours Approved', { ...opts, walletEgp: 10000 });
    await draft(approved);
    await extraRequest(approved, { decision: 'approved' });
    note(approved.user, 'Extra hours', 'Approved, no payment choice yet, wallet 10,000 EGP', 'View approved request (#88), choose pay now / installment (#90), pay by wallet or Stripe (#91), defer (#92)');

    const poor = await advisingStudent('adv.extra.lowwallet', 'Test Extra Hours Low Wallet', { ...opts, walletEgp: 100 });
    await draft(poor);
    await extraRequest(poor, { decision: 'approved' });
    note(poor.user, 'Extra hours', 'Approved, wallet only 100 EGP', 'Wallet too low error, pay with Stripe sandbox instead (#91)');

    const failed = await advisingStudent('adv.extra.failed', 'Test Extra Hours Failed Payment', opts);
    await draft(failed);
    await failedGatewayAttempt(failed, await extraRequest(failed, { decision: 'approved' }));
    note(failed.user, 'Extra hours', 'Pay now chosen, Stripe attempt 1 failed', 'Retry a failed gateway payment (#93)');

    const paid = await advisingStudent('adv.extra.paid', 'Test Extra Hours Paid', { ...opts, walletEgp: 10000 });
    await draft(paid);
    await payByWallet(paid, await extraRequest(paid, { decision: 'approved' }));
    note(paid.user, 'Extra hours', 'Paid by wallet, hours active in the draft', 'Receipt (#94), status history (#95), payment history (#97), wallet history (#89), finance records (#98-#101, #127)');

    const deferred = await advisingStudent('adv.extra.deferred', 'Test Extra Hours Deferred', opts);
    await draft(deferred);
    await defer(deferred, await extraRequest(deferred, { decision: 'approved' }));
    note(deferred.user, 'Extra hours', 'Deferred to the next installment', 'Deferred confirmation (#94), history (#97), finance records (#98-#101)');

    const refundable = await advisingStudent('adv.extra.refund', 'Test Extra Hours Refund Due', { ...opts, walletEgp: 10000 });
    await draft(refundable);
    const toRefund = await extraRequest(refundable, { decision: 'approved' });
    await payByWallet(refundable, toRefund);
    await extraHours.cancelApprovedRequest(String(toRefund._id), 'Student changed their plan.', coordinatorActor());
    note(refundable.user, 'Extra hours', 'Paid, then the request was cancelled: refund pending', 'Coordinator refunds the paid charge to the wallet (#102)');

    const cancelDeferred = await advisingStudent('adv.extra.cancel-deferred', 'Test Extra Hours Cancel Deferred', opts);
    await draft(cancelDeferred);
    const toCancel = await extraRequest(cancelDeferred, { decision: 'approved' });
    await defer(cancelDeferred, toCancel);
    await extraHours.cancelApprovedRequest(String(toCancel._id), 'Course was dropped from the term.', coordinatorActor());
    note(cancelDeferred.user, 'Extra hours', 'Deferred, then cancelled: deferred charge still outstanding', 'Coordinator cancels the unpaid deferred charge (#102)');

    const refunded = await advisingStudent('adv.extra.refunded', 'Test Extra Hours Refunded', { ...opts, walletEgp: 10000 });
    await draft(refunded);
    const done = await extraRequest(refunded, { decision: 'approved' });
    await payByWallet(refunded, done);
    await extraHours.cancelApprovedRequest(String(done._id), 'Student withdrew from the course.', coordinatorActor());
    const record = await ExtraHoursPayment.findOne({ request: done._id, status: 'succeeded' }).lean();
    await finance.refundOrCancelCharge(String(done._id), { reason: 'Refunded after cancellation.', recordId: String(record._id) }, coordinatorActor());
    note(refunded.user, 'Extra hours', 'Paid, cancelled and refunded to the wallet', 'Refunded status (#95, #97), wallet credit (#89), finance records (#98-#101)');

    const rejected = await advisingStudent('adv.extra.rejected', 'Test Extra Hours Rejected', opts);
    await draft(rejected);
    await extraRequest(rejected, { decision: 'rejected' });
    note(rejected.user, 'Extra hours', 'Request rejected with a note', 'Decision history (#95); advisor can submit a new request (#83)');

    const probation = await advisingStudent('adv.extra.probation', 'Test Extra Hours Probation', { ...opts, standing: 'probation', reason: 'probation' });
    await draft(probation, { half: true });
    note(probation.user, 'Extra hours', 'On probation', 'Extra hours blocked for probation (#83); reduced credit-hour allowance (#59, #73)');
  }],

  // ── Exit exams (#108, #109, #115) ──
  ['Exit exams', async () => {
    const opts = { semester: 9, reason: 'failedOrUnattended', fail: [[7, 0, 'failedTwice']] };
    const eligible = await advisingStudent('adv.exit.eligible', 'Test Exit Exam Eligible', opts);
    note(eligible.user, 'Exit exams', 'Exactly one remaining failed course, no request', 'Advisor requests an exit exam (#108)');

    const pending = await advisingStudent('adv.exit.pending', 'Test Exit Exam Pending', opts);
    await requestExit(pending);
    note(pending.user, 'Exit exams', 'Exit-exam request awaiting the Coordinator', 'Coordinator approves/rejects (#109); student sees Pending (#115)');

    const pendingTwo = await advisingStudent('adv.exit.pending2', 'Test Exit Exam Pending Two', opts);
    await requestExit(pendingTwo);
    note(pendingTwo.user, 'Exit exams', 'Second exit-exam request awaiting the Coordinator', 'Approve one and reject the other (#109)');

    const approved = await advisingStudent('adv.exit.approved', 'Test Exit Exam Approved', opts);
    await decideExit(await requestExit(approved), 'approved');
    note(approved.user, 'Exit exams', 'Exit exam approved', 'Student sees the response (#115); graduation plan may leave the failed course out (#103)');

    const rejected = await advisingStudent('adv.exit.rejected', 'Test Exit Exam Rejected', opts);
    await decideExit(await requestExit(rejected), 'rejected');
    note(rejected.user, 'Exit exams', 'Exit exam rejected', 'Student sees the rejection note (#115)');

    const ineligible = await advisingStudent('adv.exit.ineligible', 'Test Exit Exam Ineligible', { ...opts, fail: [[7, 0, 'failed'], [7, 1, 'failed']] });
    note(ineligible.user, 'Exit exams', 'Two remaining failed courses', 'Exit exam refused with an explanation (#108)');
  }],

  // ── Graduation plans (#103-#114) ──
  ['Graduation plans', async () => {
    const opts = { semester: 9, reason: 'transfer' };
    const none = await advisingStudent('adv.plan.new', 'Test Plan New', opts);
    note(none.user, 'Graduation plans', 'No plan yet', 'Create a plan, Suggest plan, save as draft (#103, #106)');

    const draftPlan = await advisingStudent('adv.plan.draft', 'Test Plan Draft', opts);
    await createPlan(draftPlan, { complete: false });
    note(draftPlan.user, 'Graduation plans', 'Unfinished private draft by test.advisor', 'Update (#104), delete (#105), finish and submit (#107)');

    const submitted = await advisingStudent('adv.plan.submitted', 'Test Plan Submitted', opts);
    await submitPlan(submitted);
    note(submitted.user, 'Graduation plans', 'Submitted plan awaiting the Coordinator', 'Coordinator list/filter/search/decide (#110-#113)');

    const submittedTwo = await advisingStudent('adv.plan.submitted2', 'Test Plan Submitted Two', opts);
    await submitPlan(submittedTwo);
    note(submittedTwo.user, 'Graduation plans', 'Second submitted plan awaiting the Coordinator', 'Accept one and reject the other (#113)');

    const accepted = await advisingStudent('adv.plan.accepted', 'Test Plan Accepted', opts);
    await decidePlan(await submitPlan(accepted), 'accepted', 'Accepted: the plan meets every rule.');
    note(accepted.user, 'Graduation plans', 'Accepted plan', 'Student views the accepted plan (#114); advisor sees it is final');

    const rejected = await advisingStudent('adv.plan.rejected', 'Test Plan Rejected', opts);
    await decidePlan(await submitPlan(rejected), 'rejected', 'Rejected: spread the electives over two terms.');
    note(rejected.user, 'Graduation plans', 'Rejected plan, back to draft with the decision note', 'Advisor revises and resubmits (#104, #107); decision history (#113)');

    const withExam = await advisingStudent('adv.plan.exitexam', 'Test Plan With Exit Exam', { ...opts, reason: 'failedOrUnattended', fail: [[7, 0, 'failedTwice']] });
    await decideExit(await requestExit(withExam), 'approved');
    note(withExam.user, 'Graduation plans', 'Approved exit exam for its one failed course, no plan', 'Plan can omit the failed course (#103)');
  }],

  // ── A draft with a time clash (#79) ──
  ['Clashing draft', async () => {
    const clash = await findClash();
    if (!clash) throw new Error('No course from two semesters earlier clashes with a current template');
    const student = await advisingStudent('adv.clash', 'Test Advising Clash', { major: clash.major, semester: clash.semester,
      reason: 'failedOrUnattended', fail: [[clash.semester - 2, clash.courseIndex, 'failed']] });
    const t = await template(clash.major, clash.semester, 1);
    await insertSchedule(student.user, [...t.entries, clash.entry], { template: null, lastUpdatedBy: student.advisor._id });
    note(student.user, 'Schedules', `Draft repeats failed ${clash.code}, whose ${clash.type} clashes with ${clash.clashesWith}`,
      'Validation shows the time conflict (#79); advisor picks another group or slot (#75-#78)');
    ctx.clash = { email: student.user.email, ...clash };
  }],

  // ── Probation, advisor assignment, enrollment ──
  ['Probation and assignment', async () => {
    const due = await advisingStudent('adv.probation.due', 'Test Probation Warning Due', { semester: 5, standing: 'probation', reason: 'probation', gpa: 4.0 });
    if (ctx.previousTerm) await ProbationSemester.create({ student: due.user._id, term: ctx.previousTerm._id });
    note(due.user, 'Probation', 'On probation last semester too, not warned yet', 'Coordinator/Admin runs the probation evaluation, student gets the warning (#118)');

    const warned = await advisingStudent('adv.probation.warned', 'Test Probation Already Warned', { semester: 7, standing: 'probation', reason: 'probation', gpa: 3.8 });
    if (ctx.previousTerm) await ProbationSemester.create({ student: warned.user._id, term: ctx.previousTerm._id });
    await ProbationSemester.create({ student: warned.user._id, term: ctx.term._id, warnedAt: new Date() });
    note(warned.user, 'Probation', 'Warning already handled this semester', 'Evaluation skips them (no duplicate warning, #118)');

    const unassigned = await advisingStudent('adv.unassigned', 'Test Advising Unassigned', { semester: 3, reason: 'undeclaredMajor', advisor: null });
    note(unassigned.user, 'Assignment', 'Advising student with no advisor', 'Coordinator assigns an advisor (#14, #119); student sees "no advisor" (#15)');

    const inactive = await advisingStudent('adv.inactive', 'Test Advising Inactive Enrollment', { major: 'DMET', semester: 5, reason: 'transfer', enrollmentStatus: 'inactive' });
    note(inactive.user, 'Assignment', 'Enrollment inactive (account still active)', 'Directory filters (#8); excluded from probation evaluation (#118)');
  }],
];

// ─────────────────────────────── Clash and full-slot helpers ───────────────────────────────

const overlaps = (a, b) => a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
const slotsOf = (offering, entry) => [entry.lectureSlot, entry.tutorialSlot, entry.labSlot]
  .filter(Boolean).map((id) => offering.slots.find((s) => String(s._id) === String(id))).filter(Boolean);

// A mandatory course from two semesters earlier (repeated after a fail) whose group-1 or group-2
// slots overlap the student's own group-1 template. The timetable keeps each template clash-free,
// so a clash only appears when courses from different semesters are mixed.
async function findClash() {
  const offerings = new Map((await CourseOffering.find({ term: ctx.term._id }).lean()).map((o) => [String(o.course), o]));
  const byId = new Map([...offerings.values()].map((o) => [String(o._id), o]));
  for (const [major, semester] of [['CS', 7], ['DMET', 7], ['CS', 9], ['DMET', 9], ['CS', 5], ['DMET', 5]]) {
    const t = await ScheduleTemplate.findOne({ term: ctx.term._id, major, semester, groupNumber: 1 }).lean();
    if (!t) continue;
    const taken = t.entries.flatMap((e) => slotsOf(byId.get(String(e.offering)), e).map((slot) => ({ slot, offering: byId.get(String(e.offering)) })));
    const earlier = mandatoryFor(major, semester - 2);
    for (const [courseIndex, course] of earlier.entries()) {
      const offering = offerings.get(String(course._id));
      if (!offering) continue;
      for (const group of [1, 2]) {
        const pick = (type) => offering.slots.find((s) => s.type === type && s.groupNumber === group)
          ?? offering.slots.find((s) => s.type === type);
        const entry = { offering: offering._id, lectureSlot: pick('lecture')?._id, tutorialSlot: pick('tutorial')?._id, labSlot: pick('lab')?._id };
        for (const slot of slotsOf(offering, entry)) {
          const hit = taken.find((other) => slot.sessions.some((a) => other.slot.sessions.some((b) => overlaps(a, b))));
          if (hit) {
            const other = ctx.courseById.get(String(hit.offering.course));
            return { major, semester, courseIndex, code: course.code, type: slot.type, entry,
              clashesWith: `the ${hit.slot.type} of ${other?.code ?? 'another course'}` };
          }
        }
      }
    }
  }
  return null;
}

// Fills slots so "full" is visible: the group-2 tutorial of the first course in test.adv.draft's
// draft (CS sem 5) and the lecture of one elective in use. Capacity is lowered to the seats taken.
export async function fillSlots() {
  const filled = [];
  const fill = async (offeringId, slotId) => {
    const offering = await CourseOffering.findById(offeringId).lean();
    const slot = offering.slots.find((s) => String(s._id) === String(slotId));
    if (!slot || slot.assignedCount < 1) return false;
    await CourseOffering.updateOne({ _id: offeringId, 'slots._id': slotId }, { $set: { 'slots.$.capacity': slot.assignedCount } });
    const course = ctx.courseById.get(String(offering.course));
    filled.push(`${course?.code ?? offering._id} ${slot.type} group ${slot.groupNumber} (${slot.assignedCount}/${slot.assignedCount} seats)`);
    return true;
  };

  const draftUser = await User.findOne({ email: `${PREFIX}adv.draft${STUDENT_DOMAIN}` }).lean();
  const draftSchedule = draftUser && await Schedule.findOne({ student: draftUser._id, term: ctx.term._id }).lean();
  for (const entry of draftSchedule?.entries ?? []) {
    if (entry.tutorialSlot && await fill(entry.offering, entry.tutorialSlot)) break;
  }

  const electives = new Set(ctx.courses.filter((c) => c.type === 'elective').map((c) => String(c._id)));
  const inUse = await CourseOffering.find({ term: ctx.term._id, 'slots.assignedCount': { $gte: 1 } }).lean();
  const elective = inUse.find((o) => electives.has(String(o.course)) && o.slots.some((s) => s.type === 'lecture' && s.assignedCount >= 1));
  if (elective) await fill(elective._id, elective.slots.find((s) => s.type === 'lecture' && s.assignedCount >= 1)._id);
  return filled;
}

// Every scenario record is created in the same few seconds. Move each test student's records back
// by a different number of days (keeping their order), so date filters, sorting and exports
// have a spread of dates to work with.
const DATED_MODELS = () => [ExtraHoursRequest, ExtraHoursPayment, DeferredCharge, ExtraHoursReversal, SwapRequest,
  SlotChangeRequest, MandatoryCourseRemovalRequest, GraduationPlan, ExitExamRequest, ScheduleActivity, Schedule,
  ProbationSemester, AdvisorAssignment];

function shiftDates(value, from, to, ms) {
  if (value instanceof Date) return value >= from && value <= to ? new Date(value.getTime() - ms) : value;
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, from, to, ms));
  if (value && typeof value === 'object' && !(value instanceof mongoose.Types.ObjectId) && value.constructor === Object) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, from, to, ms)]));
  }
  return value;
}

export async function spreadDates(runStartedAt) {
  const now = new Date(Date.now() + 60_000);
  const students = await User.find({ email: { $regex: `^${PREFIX.replace('.', '\\.')}.*${STUDENT_DOMAIN.replace(/\./g, '\\.')}$` } })
    .select('_id').sort({ email: 1 }).lean();
  const DAY = 24 * 60 * 60 * 1000;
  let changed = 0;
  for (const [index, { _id }] of students.entries()) {
    const ms = ((index * 7) % 60 + 1) * DAY; // 1–60 days back
    const ids = [_id];
    for (const Model of [...DATED_MODELS(), Notification, Wallet]) {
      const filter = Model === Notification ? { recipient: { $in: ids } } : { student: { $in: ids } };
      for (const doc of await Model.collection.find(filter).toArray()) {
        const shifted = shiftDates(doc, runStartedAt, now, ms);
        await Model.collection.replaceOne({ _id: doc._id }, shifted);
        changed++;
      }
    }
    const wallets = await Wallet.collection.find({ student: _id }).project({ _id: 1 }).toArray();
    for (const doc of await WalletTransaction.collection.find({ wallet: { $in: wallets.map((w) => w._id) } }).toArray()) {
      await WalletTransaction.collection.replaceOne({ _id: doc._id }, shiftDates(doc, runStartedAt, now, ms));
      changed++;
    }
  }
  return changed;
}

// ─────────────────────────────── Entry point ───────────────────────────────

// Needs the base data from index.js (terms, courses, offerings, templates, coordinator, advisors)
// in the connected database. Returns the report rows and the names of any failed groups.
export async function seedScenarios({ passwordHash }) {
  const runStartedAt = new Date();
  ctx.term = await findCurrentTerm();
  if (!ctx.term) throw new Error('No current academic term.');
  ctx.previousTerm = await AcademicTerm.findOne({ termStartDate: { $lt: ctx.term.termStartDate } }).sort({ termStartDate: -1 }).lean();
  ctx.courses = await Course.find().lean();
  ctx.courseById = new Map(ctx.courses.map((c) => [String(c._id), c]));
  ctx.coordinator = await User.findOne({ role: 'coordinator', isActive: true }).lean();
  ctx.admin = await User.findOne({ role: 'admin', isActive: true }).lean();
  ctx.passwordHash = passwordHash;
  const activeAdvisors = await AdvisorProfile.find({ removedAt: null }).select('user').lean();
  ctx.baseAdvisors = await User.find({ _id: { $in: activeAdvisors.map((a) => a.user) }, role: 'advisor', isActive: true })
    .sort({ email: 1 }).lean();

  const failures = [];
  for (const [label, build] of scenarios) {
    try {
      await build();
      console.log(`✓ Scenarios: ${label}`);
    } catch (error) {
      failures.push(label);
      console.error(`✗ Scenarios: ${label}: ${error.message}${error.details ? ` (${[].concat(error.details).join('; ')})` : ''}`);
      if (label === 'Staff') throw new Error('The test advisor is needed by every other scenario.');
    }
  }
  const fullSlots = await fillSlots();
  await spreadDates(runStartedAt);
  return { report, failures, fullSlots, clash: ctx.clash };
}
