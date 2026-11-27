import { sendSuccess } from '../utils/response.js';
import * as calendarService from '../services/calendar.service.js';

export function startOAuth(req, res) {
  res.redirect(calendarService.startOAuth(req.params.provider, req.user));
}

export async function callback(req, res) {
  const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:5173';
  try {
    await calendarService.completeOAuth({ provider: req.params.provider, code: req.query.code, state: req.query.state }, req.user);
    res.redirect(`${clientUrl}/#calendar?status=connected`);
  } catch {
    // The browser is mid-redirect, so a JSON error would strand the student on a blank page.
    res.redirect(`${clientUrl}/#calendar?status=failed`);
  }
}

export async function status(req, res) {
  sendSuccess(res, await calendarService.getCalendarStatus(req.user));
}

export async function sync(req, res) {
  sendSuccess(res, await calendarService.syncCalendar(req.user));
}

export async function unsync(req, res) {
  sendSuccess(res, await calendarService.unsyncCalendar(req.user));
}

export async function disconnect(req, res) {
  sendSuccess(res, await calendarService.disconnectCalendar(req.user));
}
