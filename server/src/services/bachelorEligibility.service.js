import { Course } from '../models/Course.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { Schedule } from '../models/Schedule.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { completedCreditHours, uniquePassedCourses } from './academicHistory.service.js';
import { eligibility } from './bachelorProject.service.js';

export async function loadBachelorAcademicData(students, season, session) {
  if (!students.length) return new Map();
  const courses = await Course.find({}).select('code curriculum creditHours').session(session).lean();
  const users = await User.find({ _id: { $in: students }, role: 'student', isActive: true }).select('_id').session(session).lean();
  const profiles = await StudentProfile.find({ user: { $in: students }, enrollmentStatus: 'active' }).session(session).lean();
  const records = await CourseRecord.find({ student: { $in: students } }).select('student course status').session(session).lean();
  const schedules = await Schedule.find({ student: { $in: students }, term: season.term, 'bachelorProject.season': season.termSeason })
    .select('student').session(session).lean();
  const registered = new Set(schedules.map((row) => String(row.student)));
  const active = new Set(users.map((row) => String(row._id)));
  const credits = new Map(courses.map((course) => [String(course._id), course.creditHours ?? 0]));
  const byStudent = new Map();
  for (const record of records) {
    const id = String(record.student);
    if (!byStudent.has(id)) byStudent.set(id, []);
    byStudent.get(id).push(record);
  }
  return new Map(profiles.filter((profile) => active.has(String(profile.user))).map((profile) => {
    const id = String(profile.user);
    const history = byStudent.get(id) ?? [];
    const passed = uniquePassedCourses(history, (record) => String(record.course));
    return [id, {
      major: profile.major, gpa: profile.gpa,
      hours: completedCreditHours(passed, (_record, course) => credits.get(course)),
      passed: new Set(passed.keys()),
      academic: eligibility(courses, history, profile.major),
      seasonEligible: profile.studentType === 'advising' ? registered.has(id) : profile.currentSemester >= 8,
    }];
  }));
}

export function checkBachelorEligibility(student, project) {
  if (!student) return { eligible: false, checks: [{ label: 'Active student enrollment', passed: false }] };
  const missingCourses = project.requiredCourses.filter((id) => !student.passed.has(String(id)));
  const checks = [
    { label: 'Bachelor curriculum eligibility', passed: student.academic.eligible, reasons: student.academic.reasons },
    { label: 'Bachelor project season eligibility', passed: student.seasonEligible },
    { label: 'Eligible major', passed: !project.majors.length || project.majors.includes(student.major) },
    { label: `At least ${project.minimumHours} completed credit hours`, passed: student.hours >= project.minimumHours },
    { label: 'Required courses completed', passed: !missingCourses.length, missingCourses },
  ];
  if (project.maximumGpa != null) {
    checks.push({ label: `GPA of ${project.maximumGpa} or better`, passed: Number.isFinite(student.gpa) && student.gpa <= project.maximumGpa });
  }
  return { eligible: checks.every((check) => check.passed), checks };
}
