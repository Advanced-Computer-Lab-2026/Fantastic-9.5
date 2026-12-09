import { BachelorAssignment } from '../models/BachelorAssignment.js';
import { BachelorPreference } from '../models/BachelorPreference.js';
import { BachelorProject } from '../models/BachelorProject.js';
import { BachelorSeason } from '../models/BachelorSeason.js';
import { BadRequestError, ConflictError, ForbiddenError } from '../utils/errors.js';
import { createNotification } from './notification.service.js';
import { allocateBachelorProjects } from './bachelorAllocationEngine.js';
import { checkBachelorEligibility, loadBachelorAcademicData } from './bachelorEligibility.service.js';
import { changeBachelorSeason } from './bachelorWorkspace.service.js';

async function snapshot(season, session) {
  const projects = await BachelorProject.find({ season: season._id, status: 'published' }).session(session).lean();
  const preferences = await BachelorPreference.find({ season: season._id, submittedAt: { $ne: null } }).session(session).lean();
  const academic = await loadBachelorAcademicData(preferences.map((row) => row.student), season, session);
  const byProject = new Map(projects.map((project) => [String(project._id), project]));
  const students = preferences.map((row) => {
    const id = String(row.student);
    const student = academic.get(id);
    return { id, choices: row.submittedChoices.map(String), hours: student?.hours ?? 0, gpa: student?.gpa,
      eligible: new Set(projects.filter((project) => checkBachelorEligibility(student, project).eligible).map((project) => String(project._id))) };
  });
  return { projects, byProject, students };
}

function validateResults(rows, { byProject, students }, changed = null) {
  const eligible = new Map(students.map((student) => [student.id, student.eligible]));
  const occupancy = new Map();
  const seen = new Set();
  for (const row of rows) {
    const student = String(row.student);
    if (!eligible.has(student) || seen.has(student)) throw new ConflictError('Allocation must contain each participant exactly once.');
    seen.add(student);
    if (!row.project) continue;
    const id = String(row.project);
    if ((!changed || changed.has(student)) && !eligible.get(student).has(id)) {
      throw new ConflictError('An assignment is no longer eligible. Resolve it before publishing.');
    }
    const count = (occupancy.get(id) ?? 0) + 1;
    if (count > (byProject.get(id)?.capacity ?? 0)) throw new ConflictError('A project would exceed capacity.');
    occupancy.set(id, count);
  }
  if (seen.size !== students.length) throw new ConflictError('Some participants are missing from the proposal.');
}

function assertCoordinator(actor) {
  if (actor.role !== 'coordinator') throw new ForbiddenError('Only coordinators may manage allocation.');
}

export function proposeBachelorAllocation(id, revision, actor) {
  assertCoordinator(actor);
  return changeBachelorSeason(id, revision, async (season, session) => {
    if (season.phase !== 'open' || Date.now() < season.deadline.getTime()) {
      throw new ConflictError('Generate the proposal once preferences close. Existing proposals are kept for review.');
    }
    const input = await snapshot(season, session);
    if (!input.students.length) throw new BadRequestError('There are no submitted preferences.');
    const rows = allocateBachelorProjects(input.projects.map((project) => ({ id: String(project._id), capacity: project.capacity })),
      input.students, season.priority);
    validateResults(rows, input);
    await BachelorAssignment.insertMany(rows.map((row) => ({ ...row, season: id })), { session });
    await BachelorSeason.updateOne({ _id: id }, { $set: { phase: 'review' } }, { session });
    return { assigned: rows.filter((row) => row.project).length, participants: rows.length };
  });
}

export function overrideBachelorAllocation(id, { revision, moves, reason }, actor) {
  assertCoordinator(actor);
  return changeBachelorSeason(id, revision, async (season, session) => {
    if (season.phase !== 'review') throw new ConflictError('Only unpublished proposals can be adjusted.');
    const input = await snapshot(season, session);
    const rows = await BachelorAssignment.find({ season: id }).session(session);
    const byStudent = new Map(rows.map((row) => [String(row.student), row]));
    const academic = new Map(input.students.map((student) => [student.id, student]));
    for (const move of moves) {
      const row = byStudent.get(move.student);
      if (!row) throw new BadRequestError('The student is not in this allocation.');
      const from = row.project;
      if ((from ? String(from) : null) === move.project) throw new BadRequestError('Choose a different assignment.');
      const choiceIndex = academic.get(move.student).choices.indexOf(move.project);
      row.project = move.project;
      row.rank = choiceIndex >= 0 ? choiceIndex + 1 : null;
      row.explanation = move.project
        ? 'A coordinator adjusted your assignment during review. Contact the coordinator for next steps.'
        : 'A coordinator reviewed your choices. No assignment is available. Contact the coordinator for next steps.';
      row.audit.push({ from, to: move.project, reason, coordinator: actor.id, at: new Date() });
    }
    validateResults(rows, input, new Set(moves.map((move) => move.student)));
    for (const move of moves) await byStudent.get(move.student).save({ session });
    return { adjusted: moves.length };
  });
}

export function publishBachelorAllocation(id, revision, actor) {
  assertCoordinator(actor);
  return changeBachelorSeason(id, revision, async (season, session) => {
    if (season.phase !== 'review') throw new ConflictError('Only a proposal under review can be published.');
    const input = await snapshot(season, session);
    const rows = await BachelorAssignment.find({ season: id }).session(session).lean();
    validateResults(rows, input);
    const publishedAt = new Date();
    await BachelorSeason.updateOne({ _id: id }, { $set: { phase: 'published', publishedAt, publishedBy: actor.id } }, { session });
    for (const row of rows) await createNotification({
      recipient: row.student, title: 'Bachelor project results published',
      message: 'Open Bachelor projects to view your result and next steps.', dedupeKey: `bachelor-allocation:${id}`,
    }, { session });
    return { publishedAt, participants: rows.length };
  });
}
