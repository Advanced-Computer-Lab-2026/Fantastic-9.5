// TODO: user controller (models: User)
// Requirements: #4 view my own profile, #10 activate/deactivate a user account (admin).
// Each handler reads the request, calls user.service.js and sends { ok: true, data }.
// No business logic or Mongoose calls here; errors go to the central error handler.
import * as userService from '../services/user.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function updateAccountStatus(req, res) {
	if (typeof req.body?.isActive !== 'boolean') {
		throw new BadRequestError('Account status must be true or false.');
	}
	sendSuccess(res, await userService.updateStudentAccountStatus(req.params.userId, req.body.isActive));
}

export async function getOwnProfile(req, res) {
  sendSuccess(res, await userService.getOwnProfile(req.user.id));
}
