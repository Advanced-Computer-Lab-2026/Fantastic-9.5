import { getMySettlementRequests, confirmSettlementChoice } from '../services/extraHoursSettlement.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMyRequests(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await getMySettlementRequests(req.user));
}

export async function chooseSettlement(req, res) {
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await confirmSettlementChoice(req.params.requestId, req.body, req.user));
}
