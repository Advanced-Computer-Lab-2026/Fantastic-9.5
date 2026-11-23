import * as advisorService from '../services/advisor.service.js';
import { EMAIL_DOMAINS } from '../constants/academicRules.js';
import { BadRequestError } from '../utils/errors.js';
import { SEARCH_MAX_LENGTH } from '../utils/search.js';
import { sendSuccess } from '../utils/response.js';

function advisorEmail(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some((key) => key !== 'email')) {
    throw new BadRequestError('Submit only the advisor’s GUC email address.');
  }
  if (typeof input.email !== 'string') {
    throw new BadRequestError('Enter the advisor’s GUC email address.');
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !email.endsWith(EMAIL_DOMAINS.staff)) {
    throw new BadRequestError(`Enter a valid staff email ending in ${EMAIL_DOMAINS.staff}.`);
  }
  return email;
}

export async function lookupAdvisor(req, res) {
  sendSuccess(res, await advisorService.lookupAdvisor(advisorEmail(req.query), req.user));
}

export async function searchAdvisors(req, res) {
  const { q = '', ...rest } = req.query;
  if (Object.keys(rest).length || typeof q !== 'string') throw new BadRequestError('Search advisors with a single "q" text.');
  if (q.length > SEARCH_MAX_LENGTH) throw new BadRequestError(`Search text must be at most ${SEARCH_MAX_LENGTH} characters.`);
  sendSuccess(res, await advisorService.searchAdvisors(q, req.user));
}

export async function listEligibleAdvisors(req, res) {
  if (Object.keys(req.query).length) throw new BadRequestError('Advisor options do not accept query parameters.');
  sendSuccess(res, await advisorService.listEligibleAdvisors(req.user));
}

export async function addAdvisor(req, res) {
  sendSuccess(res, await advisorService.addAdvisor(advisorEmail(req.body), req.user));
}

export async function removeAdvisor(req, res) {
  sendSuccess(res, await advisorService.removeAdvisor(advisorEmail(req.body), req.user));
}
