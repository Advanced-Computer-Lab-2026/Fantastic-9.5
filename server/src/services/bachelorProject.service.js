import { PROBATION_GPA_THRESHOLD } from '../constants/academicRules.js';
import { Course } from '../models/Course.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ConflictError } from '../utils/errors.js';

const english = ['AS102', 'SM101', 'CPS402', 'RPW401'];
const codeOf = course => course.code.toUpperCase().replace(/\s+/g, '');

export function eligibility(courses, records, major) {
  const passed = new Set(records.filter(r => r.status === 'passed').map(r => String(r.course)));
  const failed = new Set(records.filter(r => r.status === 'failed').map(r => String(r.course)));
  const required = courses.filter(c => c.curriculum.some(p => p.major === major && p.semester <= 6));
  const missingEnglish = english.filter(code => !courses.some(c => codeOf(c) === code && passed.has(String(c._id))));
  const outstanding = required.filter(c => !passed.has(String(c._id)) && !english.includes(codeOf(c)));
  const reasons = [];
  if (!major || !required.length) reasons.push('Major curriculum unavailable.');
  if (missingEnglish.length) reasons.push('English courses still required: ' + missingEnglish.join(', '));
  if (outstanding.length > 2 || outstanding.some(c => !failed.has(String(c._id)))) {
    reasons.push('Outstanding semester 1–6 courses: ' + outstanding.map(c => c.code).join(', '));
  }
  return { eligible: !reasons.length, reasons };
}

export function advisingReason(profile, records) {
  if (profile.advisingReason !== 'failedOrUnattended') return ({
    probation: 'Academic probation', undeclaredMajor: 'Undeclared CS or DMET major',
    transfer: 'Transfer from another major or university',
  })[profile.advisingReason] ?? 'Not recorded';
  const failures = new Map();
  for (const r of records.filter(r => r.status === 'failed')) {
    const season = r.academicYear + ':' + r.sitting;
    if (!failures.has(season)) failures.set(season, new Set());
    failures.get(season).add(String(r.course));
  }
  const reasons = [];
  if ([...failures.values()].some(courses => courses.size > 2)) reasons.push('More than two failed courses in one season');
  if (records.some(r => r.status === 'unattended')) reasons.push('Unattended courses');
  return reasons.join('; ') || 'Failed or unattended courses (recorded advising reason)';
}

export async function projectEligibility(profile, session = null) {
  const courses = await Course.find({}).select('code curriculum').session(session).lean();
  const records = await CourseRecord.find({ student: profile.user }).select('course status academicYear sitting').session(session).lean();
  return { ...eligibility(courses, records, profile.major), reason: advisingReason(profile, records) };
}

export async function validateProjectCourses(entries, profile, term, session) {
  if (!entries.length) return;
  if (profile.academicStanding === 'probation' || profile.gpa >= PROBATION_GPA_THRESHOLD) {
    throw new ConflictError('Students on probation cannot receive extra hours alongside the project.');
  }
  const offerings = await CourseOffering.find({ _id: { $in: entries.map(e => e.offering) } }).populate('course').session(session).lean();
  const approved = await ExtraHoursRequest.find({ student: profile.user, term, decision: 'approved', settlementOption: { $in: ['payNow', 'deferred'] }, activatedAt: { $ne: null },
    cancelledAt: null, revokedAt: null }).session(session).lean();
  let core = 0, humanities = 0;
  for (const entry of entries) {
    const course = offerings.find(o => String(o._id) === String(entry.offering))?.course;
    const request = approved.find(r => r.items.some(item => String(item.course) === String(course?._id)));
    if (!course || !request) throw new ConflictError('Every course accompanying the bachelor project requires approved and settled extra hours.');
    if (/^DE\d+$/.test(codeOf(course)) || /^(seminar|introduction to management|project management)$/i.test(course.name.trim())) humanities++;
    else if (course.type === 'core') core++;
    else throw new ConflictError('Only core courses and designated humanities may accompany the bachelor project.');
    entry.extraHoursRequest = request._id;
  }
  if (core > 2 || humanities > 2) throw new ConflictError('Choose at most two core and two humanities courses.');
}
