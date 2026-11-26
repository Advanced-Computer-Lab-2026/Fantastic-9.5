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

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const day = (value) => {
  const date = text(value);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestError('The date range is not valid.');
  return date;
};
// #124/#125 optional filters; the service validates their values.
const filtersOf = (query) => ({
  page: parsePage(query.page), action: text(query.action), from: day(query.from), to: day(query.to), search: text(query.search),
});

export async function listScheduleActivity(req, res) {
  sendSuccess(res, await scheduleActivityService.listScheduleActivity(filtersOf(req.query)));
}

export async function listStudentScheduleActivity(req, res) {
  if (!mongoose.isValidObjectId(req.params.studentId)) throw new BadRequestError('That student could not be found.');
  sendSuccess(res, await scheduleActivityService.listScheduleActivity({
    studentUserId: req.params.studentId, ...filtersOf(req.query),
  }));
}

export async function exportScheduleActivity(req, res) {
  const csv = await scheduleActivityService.exportScheduleActivity(filtersOf(req.query));
  res.type('text/csv').attachment('schedule-processing-history.csv').send(csv);
}

export async function exportStudentScheduleActivity(req, res) {
  if (!mongoose.isValidObjectId(req.params.studentId)) throw new BadRequestError('That student could not be found.');
  const csv = await scheduleActivityService.exportScheduleActivity({
    studentUserId: req.params.studentId, ...filtersOf(req.query),
  });
  res.type('text/csv').attachment('schedule-processing-history.csv').send(csv);
}
