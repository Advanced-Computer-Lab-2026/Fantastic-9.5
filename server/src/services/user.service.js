// TODO: user service (models: User)
// Requirements: #4 view my own profile, #10 activate/deactivate a user account (admin).
// All business logic and database access for this feature lives here. Never touch
// req/res. Throw errors from utils/errors.js; the central error handler formats them.
import mongoose from 'mongoose';
import { StudentProfile } from '../models/StudentProfile.js';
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
