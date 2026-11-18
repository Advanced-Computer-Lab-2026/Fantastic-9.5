import mongoose from 'mongoose';
import { listOwn, withdrawOwn } from '../services/studentSlotRequest.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function list(req, res) {
  if (Object.keys(req.query).some(key => key !== 'page')) throw new BadRequestError('Only a page number is accepted.');
  const value = req.query.page ?? '1';
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new BadRequestError('Choose a valid page number.');
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, await listOwn(Number(value), req.user));
}
export async function withdraw(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.requestId)) throw new BadRequestError('Choose a valid request.');
  if (Object.keys(req.query).length || Object.keys(req.body ?? {}).length) throw new BadRequestError('Withdrawal accepts only the request in the URL.');
  sendSuccess(res, await withdrawOwn(req.params.requestId, req.user));
}
