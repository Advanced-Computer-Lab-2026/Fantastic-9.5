import * as notificationService from '../services/notification.service.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listNotifications(req, res) {
  const rawPage = req.query.page;
  if (rawPage !== undefined && (typeof rawPage !== 'string' || !/^[1-9]\d{0,5}$/.test(rawPage))) {
    throw new BadRequestError('Page must be a positive whole number of at most six digits.');
  }
  const status = req.query.status ?? 'all';
  if (typeof status !== 'string' || !['all', 'unread', 'read'].includes(status)) {
    throw new BadRequestError('Notification status must be all, unread or read.');
  }
  sendSuccess(res, await notificationService.listNotifications(req.user.id, Number(rawPage ?? 1), status));
}

export async function getNotification(req, res) {
  if (!/^[a-f0-9]{24}$/i.test(req.params.notificationId)) {
    throw new BadRequestError('Choose a valid notification to view.');
  }
  sendSuccess(res, await notificationService.getNotification(req.user.id, req.params.notificationId));
}

export async function markAsRead(req, res) {
  if (!/^[a-f0-9]{24}$/i.test(req.params.notificationId)) {
    throw new BadRequestError('Choose a valid notification to mark as read.');
  }
  sendSuccess(res, await notificationService.markAsRead(req.user.id, req.params.notificationId));
}

export async function markAsUnread(req, res) {
  if (!/^[a-f0-9]{24}$/i.test(req.params.notificationId)) {
    throw new BadRequestError('Choose a valid notification to mark as unread.');
  }
  sendSuccess(res, await notificationService.markAsUnread(req.user.id, req.params.notificationId));
}

export async function getUnreadCount(req, res) {
  sendSuccess(res, await notificationService.getUnreadCount(req.user.id));
}

export async function markAllAsRead(req, res) {
  sendSuccess(res, await notificationService.markAllAsRead(req.user.id));
}
