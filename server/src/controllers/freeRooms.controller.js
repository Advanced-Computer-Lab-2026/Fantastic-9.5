import { startOfCampusDay } from '../utils/campusDate.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { getFreeRooms } from '../services/freeRooms.service.js';

export async function listFreeRooms(req, res) {
  const { date } = req.query;
  if (typeof date !== 'string' || !Number.isFinite(startOfCampusDay(date).getTime())) {
    throw new BadRequestError('Choose a valid date in YYYY-MM-DD format.');
  }
  sendSuccess(res, await getFreeRooms(date));
}
