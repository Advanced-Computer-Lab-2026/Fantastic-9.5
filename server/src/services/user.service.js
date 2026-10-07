// TODO: user service (models: User)
// Requirements: #4 view my own profile, #10 activate/deactivate a user account (admin).
// All business logic and database access for this feature lives here. Never touch
// req/res. Throw errors from utils/errors.js; the central error handler formats them.
import mongoose from 'mongoose';
import { StudentProfile } from '../models/StudentProfile.js';
import { Schedule } from '../models/Schedule.js';
import { findActiveUser } from './session.service.js';
import { findCurrentTerm, getWorkflow } from './scheduleWorkflow.service.js';
import { User } from '../models/User.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

export async function updateStudentAccountStatus(userId, isActive) {
	if (!mongoose.isValidObjectId(userId)) throw new BadRequestError('Student ID is not valid.');

	const user = await User.findOne({ _id: userId, role: 'student' });
	if (!user || !(await StudentProfile.exists({ user: userId }))) {
		throw new NotFoundError('We could not find that student account.');
	}

	user.isActive = isActive;
	await user.save();
	return { userId: String(user._id), isActive: user.isActive, updatedAt: user.updatedAt };
}

// #4: The controller supplies only the authenticated session's user ID.
export async function getOwnProfile(userId) {
  const user = await findActiveUser(userId);
  const result = {
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    student: null,
  };
  if (user.role !== 'student') return result;

  const [profile, term] = await Promise.all([
    StudentProfile.findOne({ user: user._id })
      .select('studentId studentType major currentSemester academicStanding currentAdvisor')
      .populate({ path: 'currentAdvisor', select: 'fullName email' })
      .lean(),
    findCurrentTerm(),
  ]);
  // Keep identity available when a seeded academic profile is missing.
  if (!profile) return result;

  const schedule = term
    ? await Schedule.findOne({ student: user._id, term: term._id })
      .select('readyForReviewAt processedAt').lean()
    : null;
  const advisor = profile.studentType === 'advising' ? profile.currentAdvisor : null;
  result.student = {
    studentId: profile.studentId,
    studentType: profile.studentType,
    major: profile.major,
    currentSemester: profile.currentSemester,
    academicStanding: profile.academicStanding,
    assignedAdvisor: advisor ? { fullName: advisor.fullName, email: advisor.email } : null,
    scheduleStatus: term ? getWorkflow(profile, schedule).workflowStatus : null,
    term: term ? { academicYear: term.academicYear, season: term.season } : null,
  };
  return result;
}
