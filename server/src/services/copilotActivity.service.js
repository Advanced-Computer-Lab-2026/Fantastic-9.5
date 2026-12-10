// Copilot activity for Coordinators (C7): every Copilot run in the current term, how often an option was
// applied, how well options met students' preferences, and what changed in the draft after applying.
// Outcomes, shares and changes are derived on read; nothing here is stored.
import { CopilotRun } from '../models/CopilotRun.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { COPILOT_RUN_OUTCOMES, SLOT_TYPES } from '../constants/academicRules.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { matchEveryWord } from '../utils/search.js';
import { findCurrentTerm } from './scheduleWorkflow.service.js';
import { runOutcome, toRunDto } from './copilot.service.js';

const PAGE_SIZE = 20;
const TYPE_LABELS = { lecture: 'lecture', tutorial: 'tutorial', lab: 'lab' };

function assertCoordinator(actor) {
  if (actor?.role !== 'coordinator') throw new ForbiddenError('Only Coordinators can view Copilot activity.');
}

// Share of the run's ranked and note preferences met by the applied option, or by option A when none was applied.
export function metShare(run) {
  const option = run.options?.find((item) => item.optionId === run.appliedOptionId) ?? run.options?.[0];
  const met = option?.summary?.met?.length ?? 0;
  const total = met + (option?.summary?.missed?.length ?? 0);
  return total ? met / total : null;
}

function outcomeQuery(outcome) {
  if (outcome === 'applied') return { appliedAt: { $ne: null } };
  if (outcome === 'notApplied') return { appliedAt: null, 'options.0': { $exists: true } };
  return { 'options.0': { $exists: false } };
}

async function searchQuery(search) {
  return matchEveryWord(search, async (pattern) => {
    const [profiles, users] = await Promise.all([
      StudentProfile.find({ studentId: pattern }).select('user').lean(),
      User.find({ role: 'student', fullName: pattern }).select('_id').lean(),
    ]);
    return { student: { $in: [...profiles.map((profile) => profile.user), ...users.map((user) => user._id)] } };
  });
}

async function studentsOf(ids) {
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('fullName').lean(),
    StudentProfile.find({ user: { $in: ids } }).select('user studentId').lean(),
  ]);
  const names = new Map(users.map((user) => [String(user._id), user.fullName]));
  const studentIds = new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
  return (id) => ({ id: String(id), fullName: names.get(String(id)) ?? 'Removed student', studentId: studentIds.get(String(id)) ?? null });
}

function summaryOf(runs) {
  const applied = runs.filter((run) => run.appliedAt).length;
  const shares = runs.map(metShare).filter((share) => share !== null);
  return {
    runs: runs.length,
    applied,
    appliedRate: runs.length ? applied / runs.length : null,
    noOptions: runs.filter((run) => !run.options?.length).length,
    averageMetShare: shares.length ? shares.reduce((total, share) => total + share, 0) / shares.length : null,
  };
}

export async function listCopilotActivity({ search = '', outcome = '', page = 1 }, actor) {
  assertCoordinator(actor);
  if (outcome && !COPILOT_RUN_OUTCOMES.includes(outcome)) throw new BadRequestError('Choose a valid outcome.');
  const term = await findCurrentTerm();
  if (!term) return { term: null, summary: summaryOf([]), items: [], page: 1, pages: 1, total: 0 };

  const base = { term: term._id };
  const conditions = [base, ...(outcome ? [outcomeQuery(outcome)] : [])];
  const searched = search ? await searchQuery(search) : null;
  if (searched) conditions.push(searched);
  const query = conditions.length === 1 ? base : { $and: conditions };

  const summaryFields = 'options.optionId options.summary.met options.summary.missed appliedAt appliedOptionId';
  const [allRuns, total, runs] = await Promise.all([
    CopilotRun.find(base).select(summaryFields).lean(),
    CopilotRun.countDocuments(query),
    CopilotRun.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
      .select(`student createdAt createdByRole ${summaryFields}`).populate('createdBy', 'fullName').lean(),
  ]);
  const student = await studentsOf(runs.map((run) => run.student));
  return {
    term: { id: String(term._id), academicYear: term.academicYear, season: term.season },
    summary: summaryOf(allRuns),
    items: runs.map((run) => ({
      id: String(run._id),
      createdAt: run.createdAt,
      student: student(run.student),
      createdBy: { fullName: run.createdBy?.fullName ?? 'Removed user', role: run.createdByRole },
      optionCount: run.options?.length ?? 0,
      outcome: runOutcome(run),
      appliedOptionId: run.appliedOptionId ?? null,
      metShare: metShare(run),
    })),
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
  };
}

// What the draft looks like now compared with the applied option. `offerings` maps offering id → { code, slots }.
export function changeSinceApplying(option, schedule, offerings) {
  if (!schedule) return { status: 'draftGone', addedCourses: [], removedCourses: [], changedGroups: [] };
  const applied = new Map(option.courses.map((course) => [String(course.offering), course]));
  const current = new Map(schedule.entries.map((entry) => [String(entry.offering), entry]));
  const codeOf = (offeringId) => offerings.get(offeringId)?.code ?? applied.get(offeringId)?.code ?? 'A course';
  const groupOf = (offeringId, slotId) => offerings.get(offeringId)?.slots
    .find((slot) => String(slot._id) === String(slotId))?.groupNumber;

  const addedCourses = [...current.keys()].filter((id) => !applied.has(id)).map(codeOf).sort();
  const removedCourses = [...applied.keys()].filter((id) => !current.has(id)).map(codeOf).sort();
  const changedGroups = [];
  for (const [offeringId, course] of applied) {
    const entry = current.get(offeringId);
    if (!entry) continue;
    for (const type of SLOT_TYPES) {
      const before = course.groups.find((group) => group.type === type);
      const after = entry[`${type}Slot`];
      if (String(before?.slotId ?? '') === String(after ?? '')) continue;
      const from = before ? `${before.groupNumber}` : 'none';
      const to = after ? `${groupOf(offeringId, after) ?? '?'}` : 'none';
      changedGroups.push(`${course.code} ${TYPE_LABELS[type]} ${from} → ${to}`);
    }
  }
  const edited = addedCourses.length || removedCourses.length || changedGroups.length;
  return { status: edited ? 'edited' : 'keptAsApplied', addedCourses, removedCourses, changedGroups };
}

export async function getCopilotActivityRun(runId, actor) {
  assertCoordinator(actor);
  const run = await CopilotRun.findById(runId).populate('createdBy', 'fullName').lean();
  if (!run) throw new NotFoundError('This Copilot run could not be found.');
  const student = (await studentsOf([run.student]))(run.student);
  let sinceApplying = null;
  const option = run.appliedAt ? run.options.find((item) => item.optionId === run.appliedOptionId) : null;
  if (option) {
    const schedule = await Schedule.findOne({ student: run.student, term: run.term }).select('entries').lean();
    const offeringIds = schedule ? schedule.entries.map((entry) => entry.offering) : [];
    const offerings = await CourseOffering.find({ _id: { $in: offeringIds } }).select('course slots._id slots.groupNumber')
      .populate('course', 'code').lean();
    sinceApplying = changeSinceApplying(option, schedule,
      new Map(offerings.map((offering) => [String(offering._id), { code: offering.course?.code, slots: offering.slots }])));
  }
  return { ...toRunDto(run), student, metShare: metShare(run), sinceApplying };
}
