import { sendSuccess } from '../utils/response.js';
import * as pendingWorkService from '../services/pendingWork.service.js';

export async function getPendingWork(req, res) {
  sendSuccess(res, await pendingWorkService.getPendingWork({ groupBy: req.query.groupBy }));
}
