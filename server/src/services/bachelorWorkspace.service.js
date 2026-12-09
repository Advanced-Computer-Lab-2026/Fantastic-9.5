import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { BachelorSeason } from '../models/BachelorSeason.js';
import { BachelorProject } from '../models/BachelorProject.js';
import { BachelorPreference } from '../models/BachelorPreference.js';
import { BachelorAssignment } from '../models/BachelorAssignment.js';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { Course } from '../models/Course.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { checkBachelorEligibility, loadBachelorAcademicData } from './bachelorEligibility.service.js';

export const isSupervisor = (season, actor) => actor.role !== 'student' && season.supervisors.some((id) => String(id) === actor.id);
const coordinator = (actor) => {
  if (actor.role !== 'coordinator') throw new ForbiddenError('Only coordinators may manage allocation.');
};
export const preferencesOpen = (season) => season.phase === 'open' && Date.now() < new Date(season.deadline).getTime();

export async function loadBachelorSeason(id, session = null) {
  const season = await BachelorSeason.findById(id).session(session).lean();
  if (!season) throw new NotFoundError('Bachelor project season not found.');
  const term = await AcademicTerm.findById(season.term).session(session).lean();
  if (!term) throw new NotFoundError('Academic term not found.');
  return { ...season, termSeason: term.season, academicYear: term.academicYear };
}

export async function changeBachelorSeason(id, revision, operation) {
  return mongoose.connection.transaction(async (session) => {
    const season = await loadBachelorSeason(id, session);
    if (revision != null && season.revision !== revision) throw new ConflictError('The season changed. Reload before continuing.');
    const lock = await BachelorSeason.updateOne({ _id: id, revision: season.revision },
      { $inc: { revision: 1 } }, { session });
    if (!lock.matchedCount) throw new ConflictError('The season changed. Reload before continuing.');
    return operation(season, session);
  });
}

export async function listBachelorSeasons(actor) {
  const seasons = await BachelorSeason.find({}).populate('term', 'season academicYear').sort({ deadline: -1 }).lean();
  const visible = seasons.filter((season) => season.term && (['coordinator', 'student'].includes(actor.role) || isSupervisor(season, actor)));
  const setup = actor.role === 'coordinator' ? {
    terms: await AcademicTerm.find({ season: { $in: ['winter', 'spring'] } }).select('season academicYear termEndDate').sort({ termStartDate: -1 }).lean(),
    staff: await User.find({ role: { $in: ['advisor', 'coordinator', 'admin'] }, isActive: true }).select('fullName email').sort({ fullName: 1 }).lean(),
  } : null;
  return { seasons: visible.map(({ _id, term, deadline, phase, priority, supervisors }) => ({
    _id, term, deadline, phase, priority, supervisor: isSupervisor({ supervisors }, actor),
  })), setup };
}

export async function createBachelorSeason(input, actor) {
  coordinator(actor);
  const term = await AcademicTerm.findById(input.term).lean();
  if (!term || !['winter', 'spring'].includes(term.season)) throw new BadRequestError('Select a Winter or Spring academic term.');
  if (input.deadline <= new Date() || input.deadline > term.termEndDate) {
    throw new BadRequestError('Choose a future preference deadline within or before the term end.');
  }
  const count = await User.countDocuments({ _id: { $in: input.supervisors }, role: { $in: ['advisor', 'admin', 'coordinator'] }, isActive: true });
  if (count !== input.supervisors.length) throw new BadRequestError('All supervisors must be active staff.');
  return BachelorSeason.create(input);
}

export async function getBachelorWorkspace(id, actor) {
  const season = await loadBachelorSeason(id);
  const supervisor = isSupervisor(season, actor);
  if (!['student', 'coordinator'].includes(actor.role) && !supervisor) throw new ForbiddenError('You have no access to this season.');
  const filter = { season: id };
  if (actor.role === 'student') filter.status = 'published';
  else if (actor.role !== 'coordinator') filter.supervisor = actor.id;
  const projects = await BachelorProject.find(filter).populate('supervisor', 'fullName email').sort({ title: 1 }).lean();
  const courses = await Course.find({}).select('code name').sort({ code: 1 }).lean();
  const view = { season: { id, deadline: season.deadline, phase: season.phase, revision: season.revision,
    priority: season.priority, termSeason: season.termSeason, academicYear: season.academicYear, publishedAt: season.publishedAt, open: preferencesOpen(season) },
  projects, courses, supervisor };
  if (actor.role === 'student') {
    const academic = (await loadBachelorAcademicData([actor.id], season, null)).get(actor.id);
    view.projects = projects.map((project) => ({ ...project, eligibility: checkBachelorEligibility(academic, project) }));
    view.preference = await BachelorPreference.findOne({ season: id, student: actor.id }).lean();
    if (season.phase === 'published') {
      view.result = await BachelorAssignment.findOne({ season: id, student: actor.id }).select('project rank explanation').lean();
    }
  } else {
    const submissions = await BachelorPreference.find({ season: id }).select('submittedChoices submittedAt').lean();
    view.demand = Object.fromEntries(projects.map((project) => [String(project._id), submissions.filter((entry) =>
      entry.submittedAt && String(entry.submittedChoices[0]) === String(project._id)).length]));
    if (actor.role === 'coordinator') view.participation = { drafts: submissions.length, submitted: submissions.filter((entry) => entry.submittedAt).length };
    if (actor.role === 'coordinator' || (supervisor && season.phase === 'published')) {
      view.assignments = await BachelorAssignment.find({ season: id,
        ...(actor.role !== 'coordinator' && { project: { $in: projects.map((project) => project._id) } }),
      }).populate('student', 'fullName email').lean();
      if (actor.role !== 'coordinator') {
        view.assignments = view.assignments.map(({ project, student }) => ({ project, student })).filter((row) => row.student);
      } else if (view.assignments.length) {
        const profiles = await StudentProfile.find({ user: { $in: view.assignments.map((row) => row.student?._id).filter(Boolean) } })
          .select('user studentId').lean();
        const studentIds = new Map(profiles.map((profile) => [String(profile.user), profile.studentId]));
        const academic = season.phase === 'review'
          ? await loadBachelorAcademicData(view.assignments.map((row) => row.student?._id).filter(Boolean), season, null)
          : null;
        const byProject = new Map(projects.map((project) => [String(project._id), project]));
        view.assignments = view.assignments.map((row) => {
          const project = byProject.get(String(row.project));
          const student = String(row.student?._id);
          const conflict = academic && row.project
            ? !project || !checkBachelorEligibility(academic.get(student), project).eligible
            : false;
          return { ...row, studentId: studentIds.get(student), conflict };
        });
      }
    }
  }
  return view;
}

export function saveBachelorProject(id, projectId, input, actor) {
  return changeBachelorSeason(id, null, async (season, session) => {
    if (!isSupervisor(season, actor)) throw new ForbiddenError('You are not a supervisor for this season.');
    if (!preferencesOpen(season)) throw new ConflictError('Project editing is closed.');
    const previous = projectId ? await BachelorProject.findOne({ _id: projectId, season: id, supervisor: actor.id }).session(session) : null;
    if (projectId && !previous) throw new NotFoundError('Your project was not found.');
    if ((!previous && input.status === 'archived') || previous?.status === 'archived') throw new ConflictError('Archived projects cannot be edited.');
    if (previous?.status === 'published' && await BachelorPreference.exists({
      season: id, submittedAt: { $ne: null }, submittedChoices: projectId,
    }).session(session)) throw new ConflictError('Someone has submitted this project as a choice. The project is locked.');
    const courseIds = [...new Set([...input.requiredCourses, ...input.recommendedCourses])];
    if (await Course.countDocuments({ _id: { $in: courseIds } }).session(session) !== courseIds.length) {
      throw new BadRequestError('One or more selected courses are unavailable.');
    }
    if (previous) {
      previous.set(input);
      return previous.save({ session });
    }
    const [created] = await BachelorProject.create([{ ...input, season: id, supervisor: actor.id }], { session });
    return created;
  });
}

export function saveBachelorPreferences(id, input, actor) {
  if (actor.role !== 'student') throw new ForbiddenError('Only students may rank projects.');
  return changeBachelorSeason(id, null, async (season, session) => {
    if (!preferencesOpen(season)) throw new ConflictError('The preference deadline has passed.');
    const student = (await loadBachelorAcademicData([actor.id], season, session)).get(actor.id);
    if (!student?.seasonEligible || !student.academic.eligible) throw new ForbiddenError('You are not eligible for this bachelor project season.');
    const projects = await BachelorProject.find({ _id: { $in: input.choices }, season: id, status: 'published' }).session(session).lean();
    if (projects.length !== input.choices.length || projects.some((project) => !checkBachelorEligibility(student, project).eligible)) {
      throw new BadRequestError('One of your choices is unavailable or you do not meet its eligibility rules.');
    }
    if (!preferencesOpen(season)) throw new ConflictError('The preference deadline has passed.');
    return BachelorPreference.findOneAndUpdate({ season: id, student: actor.id }, {
      $set: { choices: input.choices, ...(input.submit && { submittedChoices: input.choices, submittedAt: new Date() }) },
    }, { session, new: true, upsert: true, runValidators: true });
  });
}
