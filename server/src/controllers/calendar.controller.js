import { sendSuccess } from '../utils/response.js';
import * as calendarService from '../services/calendar.service.js';

export function startOAuth(req, res) {
  res.redirect(calendarService.startOAuth(req.params.provider, req.user));
}

export async function callback(req, res) {
  const result = await calendarService.completeOAuth({ provider: req.params.provider, code: req.query.code, state: req.query.state });
  res.redirect(`${process.env.CLIENT_URL ?? 'http://localhost:5173'}/#calendar?connected=${encodeURIComponent(result.user)}`);
}

export async function sync(req, res) {
  sendSuccess(res, await calendarService.syncCalendar(req.user));
}
