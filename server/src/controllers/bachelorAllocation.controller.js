import { MAJORS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import * as workspace from '../services/bachelorWorkspace.service.js';
import * as allocation from '../services/bachelorAllocation.service.js';

function fail(label) { throw new BadRequestError(`Invalid ${label}.`); }
function id(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) fail('record ID');
  return value.toLowerCase();
}
function text(value, limit, label, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.trim().length > limit || (required && !value.trim())) fail(label);
  return value.trim();
}
function list(value, map, maximum, label) {
  if (!Array.isArray(value) || value.length > maximum) fail(label);
  const result = value.map(map);
  if (new Set(result).size !== result.length) fail(`${label} (duplicate values)`);
  return result;
}
function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) fail(label);
  return value;
}
const revision = (value) => integer(value, 0, Number.MAX_SAFE_INTEGER, 'season revision');
const seasonId = (req) => id(req.params.season);
const body = (req) => req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : fail('request');

export async function listSeasons(req, res) { sendSuccess(res, await workspace.listBachelorSeasons(req.user)); }
export async function getSeason(req, res) { sendSuccess(res, await workspace.getBachelorWorkspace(seasonId(req), req.user)); }
export async function createSeason(req, res) {
  const data = body(req);
  const deadline = typeof data.deadline === 'string' ? new Date(data.deadline) : new Date(NaN);
  if (!Number.isFinite(deadline.getTime()) || !['hours-first', 'gpa-first'].includes(data.priority)) fail('deadline or priority policy');
  const supervisors = list(data.supervisors, id, 100, 'supervisors');
  if (!supervisors.length) fail('supervisors');
  sendSuccess(res, await workspace.createBachelorSeason({ term: id(data.term), deadline, supervisors, priority: data.priority }, req.user), 201);
}
export async function saveProject(req, res) {
  const data = body(req);
  const { status, maximumGpa } = data;
  if (!['draft', 'published', 'archived'].includes(status)) fail('project status');
  if (maximumGpa != null && (!Number.isFinite(maximumGpa) || maximumGpa < 0.7 || maximumGpa > 5)) fail('maximum GPA');
  const majors = list(data.majors ?? [], (major) => MAJORS.includes(major) ? major : fail('major'), 10, 'majors');
  const input = {
    status, maximumGpa: maximumGpa ?? null, majors,
    title: text(data.title, 140, 'title', true), topic: text(data.topic, 100, 'topic', true),
    summary: text(data.summary, 320, 'summary', status === 'published'),
    description: text(data.description, 6000, 'description', status === 'published'),
    objectives: text(data.objectives, 3000, 'objectives'), deliverables: text(data.deliverables, 3000, 'deliverables'),
    resources: text(data.resources, 3000, 'resources'),
    skills: list(data.skills ?? [], (skill) => text(skill, 80, 'skill', true), 30, 'skills'),
    requiredCourses: list(data.requiredCourses ?? [], id, 40, 'required courses'),
    recommendedCourses: list(data.recommendedCourses ?? [], id, 40, 'recommended courses'),
    minimumHours: integer(data.minimumHours ?? 0, 0, 300, 'minimum completed hours'),
    capacity: integer(data.capacity, 1, 100, 'capacity'),
  };
  sendSuccess(res, await workspace.saveBachelorProject(seasonId(req), req.params.project ? id(req.params.project) : null, input, req.user));
}
export async function savePreferences(req, res) {
  const data = body(req);
  const choices = list(data.choices, id, 30, 'ranked choices');
  if (typeof data.submit !== 'boolean' || (data.submit && !choices.length)) fail('submission');
  sendSuccess(res, await workspace.saveBachelorPreferences(seasonId(req), { choices, submit: data.submit }, req.user));
}
export async function propose(req, res) {
  sendSuccess(res, await allocation.proposeBachelorAllocation(seasonId(req), revision(body(req).revision), req.user));
}
export async function override(req, res) {
  const data = body(req);
  const moves = list(data.moves, (move) => {
    if (!move || typeof move !== 'object') fail('assignment change');
    return { student: id(move.student), project: move.project === null ? null : id(move.project) };
  }, 2, 'assignment changes');
  if (!moves.length || new Set(moves.map((move) => move.student)).size !== moves.length) fail('assignment changes');
  sendSuccess(res, await allocation.overrideBachelorAllocation(seasonId(req), {
    revision: revision(data.revision), moves, reason: text(data.reason, 500, 'reason', true),
  }, req.user));
}
export async function publish(req, res) {
  const data = body(req);
  if (data.confirm !== true) fail('publication confirmation');
  sendSuccess(res, await allocation.publishBachelorAllocation(seasonId(req), revision(data.revision), req.user));
}
