import mongoose from 'mongoose';
import * as preferenceService from '../services/preference.service.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';

export async function getMine(req, res) {
  sendSuccess(res, await preferenceService.getMyPreferences(req.termId, req.user));
}

export async function saveMine(req, res) {
  sendSuccess(res, await preferenceService.saveMyPreferences(req.validated, req.user));
}

export async function getStudentPreferences(req, res) {
  if (!mongoose.isValidObjectId(req.params.studentId)) {
    throw new BadRequestError('Student ID is not valid.');
  }
  sendSuccess(res, await preferenceService.getStudentPreferences(req.params.studentId));
}
