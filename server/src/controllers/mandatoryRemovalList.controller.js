// Mandatory-course removal request directory for Coordinators: #65 list, #66 search.
// Reads and validates the query, calls the service and sends { ok: true, data }.
import * as mandatoryRemovalListService from '../services/mandatoryRemovalList.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';

const QUERY_KEYS = ['page', 'search'];

function searchText(value) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw new BadRequestError('Search must be a single value.');
  const text = value.trim();
  if (text.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Search with at most ${SEARCH_MAX_LENGTH} characters.`);
  return text;
}

function page(value) {
  if (value === undefined) return 1;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) throw new BadRequestError('The page number is not valid.');
  return number;
}

export async function listRemovalRequests(req, res) {
  if (Object.keys(req.query).some((key) => !QUERY_KEYS.includes(key))) {
    throw new BadRequestError('Search removal requests by student ID, course code or Advisor name or email only.');
  }
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await mandatoryRemovalListService.listRemovalRequests(
    { search: searchText(req.query.search), page: page(req.query.page) }, req.user));
}
