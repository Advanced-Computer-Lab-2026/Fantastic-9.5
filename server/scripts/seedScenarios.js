// Ready-made test scenarios: one account per state you would otherwise have to click your way to.
//   cd server && npm run seed:scenarios               remove old scenario data, then create it fresh
//   cd server && npm run seed:scenarios -- --remove   only remove scenario data
//
// Run it after `npm run seed` (it needs the terms, courses, offerings, templates and the coordinator
// that seed creates). It is ADDITIVE: it never wipes anything. Every account it creates has an email
// starting with `test.`, and removal deletes only those accounts and the records that belong to them
// (seats they hold are released). Password for every account: Password123!
//
// Requests, approvals, payments, plans and swaps are made through the app's own services, so each
// scenario holds exactly the data (and notifications) the real UI would have produced.
// Development databases only. No emails are sent while it runs.
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

// The services trigger a Mongoose deprecation warning on every update; keep the output readable.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => (String(warning).startsWith('mongoose:') ? undefined : emitWarning(warning, ...rest));

// Never send real email from a seed: notification emails are best effort and fail quietly without SMTP.
delete process.env.SMTP_HOST;
delete process.env.MAIL_FROM;
// #92 needs an installment date; use one for this run only if .env has none.
process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE ||= nextInstallmentDate();

const { User } = await import('../src/models/User.js');
const { StudentProfile } = await import('../src/models/StudentProfile.js');
const { AdvisorProfile } = await import('../src/models/AdvisorProfile.js');
const { AdvisorAssignment } = await import('../src/models/AdvisorAssignment.js');
const { AcademicTerm } = await import('../src/models/AcademicTerm.js');
const { Course } = await import('../src/models/Course.js');
const { CourseOffering } = await import('../src/models/CourseOffering.js');
const { ScheduleTemplate } = await import('../src/models/ScheduleTemplate.js');
const { Schedule } = await import('../src/models/Schedule.js');
const { SchedulingPreference } = await import('../src/models/SchedulingPreference.js');
const { CourseRecord } = await import('../src/models/CourseRecord.js');
const { Wallet } = await import('../src/models/Wallet.js');
const { WalletTransaction } = await import('../src/models/WalletTransaction.js');
const { Notification } = await import('../src/models/Notification.js');
const { PasswordResetOtp } = await import('../src/models/PasswordResetOtp.js');
const { SwapRequest } = await import('../src/models/SwapRequest.js');
const { SlotChangeRequest } = await import('../src/models/SlotChangeRequest.js');
const { MandatoryCourseRemovalRequest } = await import('../src/models/MandatoryCourseRemovalRequest.js');
const { ExtraHoursRequest } = await import('../src/models/ExtraHoursRequest.js');
const { ExtraHoursPayment } = await import('../src/models/ExtraHoursPayment.js');
const { DeferredCharge } = await import('../src/models/DeferredCharge.js');
const { ExtraHoursReversal } = await import('../src/models/ExtraHoursReversal.js');
const { CalendarConnection } = await import('../src/models/CalendarConnection.js');
const { ScheduleActivity } = await import('../src/models/ScheduleActivity.js');
const { GraduationPlan } = await import('../src/models/GraduationPlan.js');
const { ExitExamRequest } = await import('../src/models/ExitExamRequest.js');
const { ProbationSemester } = await import('../src/models/ProbationSemester.js');
const { findCurrentTerm } = await import('../src/services/scheduleWorkflow.service.js');
const lifecycle = await import('../src/services/advisingLifecycle.service.js');
const slotChange = await import('../src/services/slotChange.service.js');
const studentSlot = await import('../src/services/studentSlotRequest.service.js');
const removal = await import('../src/services/mandatoryRemoval.service.js');
const extraHours = await import('../src/services/extraHours.service.js');
const settlement = await import('../src/services/extraHoursSettlement.service.js');
const payment = await import('../src/services/extraHoursPayment.service.js');
const installment = await import('../src/services/extraHoursInstallment.service.js');
const finance = await import('../src/services/extraHoursFinance.service.js');
const exitExam = await import('../src/services/exitExam.service.js');
const plans = await import('../src/services/graduationPlan.service.js');
const { suggestPlan } = await import('../src/services/graduationPlanSuggestion.service.js');
const swaps = await import('../src/services/swapRequest.service.js');
const { completeSwapRequest } = await import('../src/services/swapCompletion.service.js');
const { getSwapCandidates } = await import('../src/services/swapCandidates.service.js');
const { saveMyPreferences } = await import('../src/services/preference.service.js');

const PASSWORD = 'Password123!';
const PREFIX = 'test.';
const STUDENT_DOMAIN = '@student.guc.edu.eg';
const STAFF_DOMAIN = '@guc.edu.eg';
const removeOnly = process.argv.includes('--remove');
const GOOD_GRADES = ['A', 'A-', 'B+', 'B', 'A+'];
const WEAK_GRADES = ['C', 'C-', 'D', 'C+', 'D'];
const newId = () => new mongoose.Types.ObjectId();
const seasonOf = (semester) => (semester % 2 === 1 ? 'winter' : 'spring');
const actorOf = (user) => ({ id: String(user._id), role: user.role, email: user.email, fullName: user.fullName });

function nextInstallmentDate() {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() + 2, 1);
  return date.toISOString().slice(0, 10);
}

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

async function removeScenarios() {
  const users = await User.find({ email: { $regex: `^${PREFIX.replace('.', '\\.')}` } }).select('_id').lean();
  const ids = users.map((u) => u._id);
  if (!ids.length) return 0;

  for (const schedule of await Schedule.find({ student: { $in: ids } }).lean()) await seatChange(schedule.entries, -1);

  const owned = { $in: ids };
  const requests = await ExtraHoursRequest.find({ student: owned }).select('_id').lean();
  const related = [
    ...requests,
    ...await SwapRequest.find({ student: owned }).select('_id').lean(),
    ...await SlotChangeRequest.find({ student: owned }).select('_id').lean(),
    ...await MandatoryCourseRemovalRequest.find({ student: owned }).select('_id').lean(),
    ...await ExtraHoursPayment.find({ student: owned }).select('_id').lean(),
    ...await DeferredCharge.find({ student: owned }).select('_id').lean(),
    ...await ExtraHoursReversal.find({ student: owned }).select('_id').lean(),
    ...await GraduationPlan.find({ student: owned }).select('_id').lean(),
    ...await ExitExamRequest.find({ student: owned }).select('_id').lean(),
    ...await Schedule.find({ student: owned }).select('_id').lean(),
  ].map((doc) => doc._id);
  const wallets = await Wallet.find({ student: owned }).select('_id').lean();

  await Promise.all([
    Notification.deleteMany({ $or: [{ recipient: owned }, { 'related.item': { $in: [...related, ...ids] } }] }),
    WalletTransaction.deleteMany({ wallet: { $in: wallets.map((w) => w._id) } }),
    Wallet.deleteMany({ student: owned }),
    ExtraHoursReversal.deleteMany({ student: owned }),
    ExtraHoursPayment.deleteMany({ student: owned }),
    DeferredCharge.deleteMany({ student: owned }),
    ExtraHoursRequest.deleteMany({ student: owned }),
    SwapRequest.deleteMany({ $or: [{ student: owned }, { completedWith: owned }] }),
    SlotChangeRequest.deleteMany({ student: owned }),
    MandatoryCourseRemovalRequest.deleteMany({ student: owned }),
    GraduationPlan.deleteMany({ $or: [{ student: owned }, { createdBy: owned }] }),
    ExitExamRequest.deleteMany({ $or: [{ student: owned }, { requestedBy: owned }] }),
    ProbationSemester.deleteMany({ student: owned }),
    ScheduleActivity.deleteMany({ $or: [{ student: owned }, { performedBy: owned }] }),
    CalendarConnection.deleteMany({ user: owned }),
    SchedulingPreference.deleteMany({ student: owned }),
    CourseRecord.deleteMany({ student: owned }),
    Schedule.deleteMany({ student: owned }),
    AdvisorAssignment.deleteMany({ $or: [{ student: owned }, { advisor: owned }] }),
    AdvisorProfile.deleteMany({ user: owned }),
    StudentProfile.deleteMany({ user: owned }),
    PasswordResetOtp.deleteMany({ user: owned }),
  ]);
  await User.deleteMany({ _id: owned });
  return ids.length;
}

// ─────────────────────────────── Building blocks ───────────────────────────────

const ctx = {}; // filled in main(): term, previousTerm, courses, coordinator, admin, advisor, passwordHash
let nextStudentNumber = 1;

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
  major = 'CS', semester, group = 1, standing = 'good', gpa, reason = 'transfer', advisor = ctx.advisor,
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
  return { user, major, semester, group };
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
  return insertSchedule(student.user, entries, { template: null, lastUpdatedBy: ctx.advisor._id });
}

const versionOf = async (user) => (await Schedule.findOne({ student: user._id, term: ctx.term._id }).select('__v').lean()).__v ?? 0;
const advisorActor = () => actorOf(ctx.advisor);
const coordinatorActor = () => actorOf(ctx.coordinator);

async function readyForReview(student) {
  await lifecycle.markReadyForReview(String(student.user._id), await versionOf(student.user), advisorActor());
}
async function processed(student) {
  if (!(await Schedule.exists({ student: student.user._id, readyForReviewAt: { $ne: null } }))) await readyForReview(student);
  await lifecycle.processSchedule(String(student.user._id), await versionOf(student.user), advisorActor());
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
  const request = await extraHours.requestExtraHours(String(student.user._id), { termId: String(ctx.term._id), courseIds }, advisorActor());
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
  const suggestion = await suggestPlan(studentId, [], advisorActor());
  const terms = suggestion.terms.map((t) => ({ ...t, courses: [...t.courses] }));
  if (!complete) return terms.slice(0, 1).map((t) => ({ ...t, courses: t.courses.slice(0, 1) }));
  // Electives are the Advisor's choice, so the suggestion leaves them out; place the needed ones.
  const options = await plans.getPlanningOptions(studentId, advisorActor());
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
  const { plan } = await plans.createPlan(String(student.user._id), terms, advisorActor());
  return plan;
}
async function submitPlan(student) {
  const plan = await createPlan(student);
  await plans.submitPlan(plan.id, plan.version ?? 0, advisorActor());
  return GraduationPlan.findById(plan.id).lean();
}
async function decidePlan(plan, decision, responseNote) {
  await plans.decidePlan({ planId: String(plan._id), decision, responseNote, expectedVersion: plan.__v ?? 0 }, coordinatorActor());
}

async function requestExit(student) {
  const options = await exitExam.getExitExamOptions(String(student.user._id), advisorActor());
  if (!options.eligible) throw new Error(`Not eligible for an exit exam: ${options.message}`);
  await exitExam.requestExitExam({ student: String(student.user._id), course: options.course.id, reasonType: 'notOffered',
    reason: `${options.course.code} is not offered again before the student's planned graduation.` }, advisorActor());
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
  const targets = [];
  for (const entry of schedule.entries) {
    for (const type of ['tutorial', 'lab', 'lecture']) {
      const current = entry[`${type}Slot`];
      const others = offerings.get(String(entry.offering)).slots.filter((s) => s.type === type && String(s._id) !== String(current));
      if (current && others.length) targets.push({ offering: String(entry.offering), slotType: type, currentSlot: String(current), replacement: String(others[0]._id) });
    }
  }
  return targets;
}
async function submitSlot(student, target, note) {
  return slotChange.submitChange(actorOf(student.user), { offering: target.offering, slotType: target.slotType,
    currentSlot: target.currentSlot, preferenceNote: note });
}

// ─────────────────────────────── Scenarios ───────────────────────────────

const report = []; // { area, email, state, tests }
function note(user, area, state, tests) { report.push({ area, email: user.email, state, tests }); }

const scenarios = [
  // ── Staff ──
  ['Staff', async () => {
    ctx.advisor = await makeUser('advisor', 'Test Advisor', 'advisor');
    await AdvisorProfile.create({ user: ctx.advisor._id, addedAt: new Date() });
    note(ctx.advisor, 'Staff', 'Advisor of every test.* advising student', 'Advisor views: student list (#50-#53), drafts, requests, plans, exit exams');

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
    await insertSchedule(bachelor.user, [], { template: null, lastUpdatedBy: ctx.advisor._id });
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
    await slotChange.decide(approved.id, advisorActor(), 'approved', toApprove.replacement, 'Approved, there is a free seat.');
    const rejected = await submitSlot(student, toReject, 'I prefer an earlier group.');
    await slotChange.decide(rejected.id, advisorActor(), 'rejected', null, 'That group is needed for students with clashes.');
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
    const context = await removal.getRemovalContext(String(student.user._id), advisorActor());
    const requestable = context.courses.map((course) => ({ course, reason: course.reasons.find((r) => r.allowed && r.value !== 'restrictedPair') }))
      .filter((item) => item.reason);
    if (requestable.length < 3) throw new Error(`Only ${requestable.length} mandatory courses can be requested for removal`);
    const submit = async ({ course, reason }) => {
      await removal.requestRemoval(String(student.user._id), { courseId: course.courseId, reasonType: reason.value,
        reason: `${reason.label}: confirmed with the student's transcript.` }, advisorActor());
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

// ─────────────────────────────── Main ───────────────────────────────

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (server/.env).');
  await mongoose.connect(process.env.MONGO_URI);
  const { name, host } = mongoose.connection;
  console.log(`Database "${name}" on ${host}`);

  const removed = await removeScenarios();
  console.log(`✓ Removed ${removed} earlier test.* account(s) and their records`);
  if (removeOnly) return;

  ctx.term = await findCurrentTerm();
  if (!ctx.term) throw new Error('No academic term exists. Run npm run seed first.');
  ctx.previousTerm = await AcademicTerm.findOne({ termStartDate: { $lt: ctx.term.termStartDate } }).sort({ termStartDate: -1 }).lean();
  ctx.courses = await Course.find().lean();
  ctx.courseById = new Map(ctx.courses.map((c) => [String(c._id), c]));
  ctx.coordinator = await User.findOne({ role: 'coordinator', isActive: true }).lean();
  ctx.admin = await User.findOne({ role: 'admin', isActive: true }).lean();
  if (!ctx.coordinator) throw new Error('Needs an active Coordinator account. Run npm run seed first.');
  ctx.passwordHash = await bcrypt.hash(PASSWORD, 10);
  console.log(`Current term: ${ctx.term.season} ${ctx.term.academicYear}\n`);

  const failures = [];
  for (const [label, build] of scenarios) {
    try {
      await build();
      console.log(`✓ ${label}`);
    } catch (error) {
      failures.push(label);
      console.error(`✗ ${label}: ${error.message}${error.details ? ` (${[].concat(error.details).join('; ')})` : ''}`);
      if (label === 'Staff') throw new Error('The test advisor is needed by every other scenario.');
    }
  }

  let area = '';
  console.log(`\nPassword for every account: ${PASSWORD}   (coordinator: ${ctx.coordinator.email}${ctx.admin ? `, admin: ${ctx.admin.email}` : ''})`);
  for (const row of report) {
    if (row.area !== area) console.log(`\n${(area = row.area).toUpperCase()}`);
    console.log(`  ${row.email}\n      ${row.state}\n      → ${row.tests}`);
  }
  if (failures.length) {
    console.error(`\n${failures.length} scenario group(s) failed: ${failures.join(', ')}. The rest were created.`);
    process.exitCode = 1;
  }
}

main()
  .catch((error) => { console.error(`✗ ${error.message}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
