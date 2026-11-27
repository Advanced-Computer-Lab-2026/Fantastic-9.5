// Slot-change request list for staff: #43 list, #44 search, #45 filters, #46 open one request.
// Reads and validates the query, calls the service and sends { ok: true, data }.
import mongoose from 'mongoose';
import * as slotChangeListService from '../services/slotChangeList.service.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';

const FILTER_KEYS = ['page', 'search', 'status', 'advisor', 'course', 'from', 'to'];

function single(value, label) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string') throw new BadRequestError(`${label} must be a single value.`);
  return value.trim();
}

function objectId(value, label) {
  const id = single(value, label);
  if (id && !mongoose.isObjectIdOrHexString(id)) throw new BadRequestError(`Choose a valid ${label}.`);
  return id.toLowerCase();
}

function day(value, label) {
  const date = single(value, label);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestError(`The ${label} is not valid.`);
  return date;
}

function searchText(value) {
  const text = single(value, 'search');
  if (text.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Search with at most ${SEARCH_MAX_LENGTH} characters.`);
  return text;
}

function page(value) {
  if (value === undefined) return 1;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) throw new BadRequestError('The page number is not valid.');
  return number;
}

export async function listRequests(req, res) {
  if (Object.keys(req.query).some((key) => !FILTER_KEYS.includes(key))) throw new BadRequestError('Search requests or filter them by status, advisor, course or submission date only.');
  const filters = {
    page: page(req.query.page),
    search: searchText(req.query.search),
    status: single(req.query.status, 'status'),
    advisor: objectId(req.query.advisor, 'advisor'),
    course: objectId(req.query.course, 'course'),
    from: day(req.query.from, 'start date'),
    to: day(req.query.to, 'end date'),
  };
  sendSuccess(res, await slotChangeListService.listRequests(filters, req.user));
}

export async function getRequestDetails(req, res) {
  if (Object.keys(req.query).length) throw new BadRequestError('This request does not accept query parameters.');
  sendSuccess(res, await slotChangeListService.getRequestDetails(req.params.requestId, req.user));
}
