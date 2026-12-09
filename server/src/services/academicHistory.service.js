import { Course } from '../models/Course.js';
import { CourseRecord } from '../models/CourseRecord.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { TRANSCRIPT_SITTINGS } from '../constants/academicRules.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

async function academicStudent(studentId, actor) {
  if (!['student', 'advisor', 'coordinator'].includes(actor?.role)
    || (actor.role === 'student' && actor.id !== studentId)) {
    throw new ForbiddenError('You may view only your own academic history and transcript.');
  }
  const profile = await StudentProfile.findOne({ user: studentId })
    .select('studentId studentType faculty major gpa currentSemester currentAdvisor user')
    .populate({ path: 'user', match: { role: 'student' }, select: 'fullName email' })
    .populate({ path: 'currentAdvisor', select: 'fullName email' }).lean();
  if (!profile?.user) throw new NotFoundError('This student’s academic profile is unavailable. Return to the student directory.');
  if (profile.studentType !== 'advising') {
    throw new ForbiddenError('Academic history and transcripts are available here only for advising students.');
  }
  return {
    userId: String(profile.user._id), fullName: profile.user.fullName, email: profile.user.email,
    studentId: profile.studentId, faculty: profile.faculty, major: profile.major,
    gpa: profile.gpa ?? null, currentSemester: profile.currentSemester,
    assignedAdvisor: profile.currentAdvisor ? {
      fullName: profile.currentAdvisor.fullName, email: profile.currentAdvisor.email,
    } : null,
  };
}

function courseDetails(course) {
  return {
    id: course ? String(course._id) : null,
    code: course?.code ?? 'Unavailable', name: course?.name ?? 'Course no longer in catalogue',
    creditHours: course?.creditHours ?? null,
  };
}

async function recordsFor(studentId, academicYear) {
  const records = await CourseRecord.find({ student: studentId, ...(academicYear ? { academicYear } : {}) })
    .select('course academicYear sitting status grade')
    .populate({ path: 'course', select: 'code name creditHours' }).lean();
  return records.map((record) => ({
    id: String(record._id), course: courseDetails(record.course), academicYear: record.academicYear,
    sitting: record.sitting, status: record.status, grade: record.grade ?? null,
  })).sort((a, b) => b.academicYear.localeCompare(a.academicYear)
    || TRANSCRIPT_SITTINGS.indexOf(b.sitting) - TRANSCRIPT_SITTINGS.indexOf(a.sitting)
    || a.course.code.localeCompare(b.course.code));
}

// A repeat pass earns credit once; transcripts retain every attempt.
export function uniquePassedCourses(records, courseKey) {
  const passed = new Map();
  for (const record of records) {
    const key = courseKey(record);
    if (record.status === 'passed' && !passed.has(key)) passed.set(key, record);
  }
  return passed;
}

export function completedCreditHours(passed, creditsFor) {
  let total = 0;
  for (const [key, record] of passed) total += creditsFor(record, key) ?? 0;
  return total;
}

export async function getAcademicHistory(studentId, actor) {
  const student = await academicStudent(studentId, actor);
  const [records, curriculum] = await Promise.all([
    recordsFor(studentId),
    Course.find({ 'curriculum.major': student.major })
      .select('code name creditHours curriculum prerequisites offeringSeasons')
      .populate({ path: 'prerequisites', select: 'code name' }).sort({ code: 1 }).lean(),
  ]);
  const completed = uniquePassedCourses(records, (record) => record.course.id ?? record.id);
  const current = new Map();
  for (const record of records) {
    const key = record.course.id ?? record.id;
    if (record.status === 'current' && !completed.has(key) && !current.has(key)) current.set(key, record);
  }
  return {
    student: { ...student, completedHours: completedCreditHours(completed, (record) => record.course.creditHours) },
    completedCourses: [...completed.values()], currentCourses: [...current.values()],
    remainingCourses: curriculum.filter((course) => !completed.has(String(course._id)) && !current.has(String(course._id)))
      .map((course) => ({ ...courseDetails(course),
        recommendedSemester: course.curriculum.find((entry) => entry.major === student.major)?.semester ?? null,
        prerequisites: course.prerequisites.map(courseDetails), offeringSeasons: course.offeringSeasons,
      })),
    academicYears: [...new Set(records.map((record) => record.academicYear))],
  };
}

export async function getTranscript(studentId, academicYear, actor) {
  const student = await academicStudent(studentId, actor);
  const records = await recordsFor(studentId, academicYear);
  if (!records.length) throw new NotFoundError('No transcript is recorded for this academic year. Choose an attended year.');
  return {
    student, academicYear,
    sittings: TRANSCRIPT_SITTINGS.map((sitting) => ({
      sitting, results: records.filter((record) => record.sitting === sitting).sort((a, b) => a.course.code.localeCompare(b.course.code)),
    })).filter((group) => group.results.length),
  };
}
