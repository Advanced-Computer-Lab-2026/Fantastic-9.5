import mongoose from 'mongoose';
import * as mandatoryRemovalListService from '../services/mandatoryRemovalList.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';

const QUERY_KEYS = ['page', 'search', 'advisor', 'status', 'from', 'to'];

function single(value, label) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw new BadRequestError(`${label} must be a single value.`);
  return value.trim();
}

function searchText(value) {
  const text = single(value, 'Search');
  if (text.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Search with at most ${SEARCH_MAX_LENGTH} characters.`);
  return text;
}

function page(value) {
  if (value === undefined) return 1;
  const number = Number(single(value, 'Page'));
  if (!Number.isSafeInteger(number) || number < 1) throw new BadRequestError('The page number is not valid.');
  return number;
}

export async function listRemovalRequests(req, res) {
  if (Object.keys(req.query).some((key) => !QUERY_KEYS.includes(key))) {
    throw new BadRequestError('Search removal requests or filter them by Advisor, status or submission date only.');
  }
  const advisor = single(req.query.advisor, 'Advisor');
  if (advisor && !mongoose.isObjectIdOrHexString(advisor)) throw new BadRequestError('Choose a valid Advisor.');
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await mandatoryRemovalListService.listRemovalRequests({
    search: searchText(req.query.search),
    page: page(req.query.page),
    advisor,
    status: single(req.query.status, 'Status'),
    from: single(req.query.from, 'Start date'),
    to: single(req.query.to, 'End date'),
  }, req.user));
}

export async function getRemovalRequestDetails(req, res) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
  const { requestId } = req.params;
  if (!mongoose.isObjectIdOrHexString(requestId)) throw new BadRequestError('Choose a valid removal request.');
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await mandatoryRemovalListService.getRemovalRequestDetails(requestId, req.user));
}
