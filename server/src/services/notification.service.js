import { Notification } from '../models/Notification.js';
import { NotFoundError } from '../utils/errors.js';

const pageSize = 20;
const fields = '_id title message createdAt readAt';

function toNotification(notification) {
  return {
    id: String(notification._id),
    title: notification.title,
    message: notification.message,
    createdAt: notification.createdAt,
    readAt: notification.readAt ?? null,
  };
}

export async function listNotifications(userId, page = 1) {
  const filter = { recipient: userId };
  const [notifications, total] = await Promise.all([
    Notification.find(filter).select(fields).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize).limit(pageSize).lean(),
    Notification.countDocuments(filter),
  ]);
  return {
    notifications: notifications.map(toNotification),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function markAsRead(userId, notificationId) {
  const owned = { _id: notificationId, recipient: userId };
  // The ownership condition is part of the atomic write. Preserve the first read time.
  const updated = await Notification.findOneAndUpdate(
    { ...owned, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true, runValidators: true },
  ).select(fields).lean();
  const notification = updated ?? await Notification.findOne(owned).select(fields).lean();
  if (!notification) throw new NotFoundError('This notification is not available in your inbox.');
  return { notification: toNotification(notification) };
}
