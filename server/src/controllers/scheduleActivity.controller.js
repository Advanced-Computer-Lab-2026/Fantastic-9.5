import mongoose from 'mongoose';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';
import * as scheduleActivityService from '../services/scheduleActivity.service.js';

function parsePage(value) {
  if (value === undefined) return 1;
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) throw new BadRequestError('The page number is not valid.');
  return page;
}

export async function listScheduleActivity(req, res) {
  sendSuccess(res, await scheduleActivityService.listScheduleActivity({ page: parsePage(req.query.page) }));
}

export async function listStudentScheduleActivity(req, res) {
  if (!mongoose.isValidObjectId(req.params.studentId)) throw new BadRequestError('That student could not be found.');
  sendSuccess(res, await scheduleActivityService.listScheduleActivity({
    studentUserId: req.params.studentId, page: parsePage(req.query.page),
  }));
}
