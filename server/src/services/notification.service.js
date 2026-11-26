import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { NotFoundError } from '../utils/errors.js';

const pageSize = 20;
const fields = '_id title message createdAt readAt related';

function toNotification(notification) {
  return {
    id: String(notification._id),
    title: notification.title,
    message: notification.message,
    createdAt: notification.createdAt,
    readAt: notification.readAt ?? null,
    // What the notification is about (e.g. an extra-hours request), so the client can link to it.
    related: notification.related?.kind ? { kind: notification.related.kind, id: String(notification.related.item) } : null,
  };
}

// Creates an in-app notification (#5) for one recipient; callers decide when it matters.
export async function createNotification({ recipient, title, message, related = null, dedupeKey }) {
  if (!dedupeKey) return Notification.create({ recipient, title, message, related });
  return Notification.findOneAndUpdate(
    { recipient, ...(dedupeKey ? { dedupeKey } : {}) },
    { $setOnInsert: { recipient, title, message, related, ...(dedupeKey ? { dedupeKey } : {}) } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

export async function notifyCoordinators({ title, message, related, dedupeKey }) {
  if (mongoose.connection.readyState !== 1) return { notified: 0 };
  const coordinators = await User.find({ role: 'coordinator', isActive: true }).select('_id').lean();
  await Promise.all(coordinators.map(({ _id: recipient }) => createNotification({
    recipient, title, message, related, dedupeKey: `${dedupeKey}:${recipient}`,
  })));
}

export async function listNotifications(userId, page = 1, status = 'all') {
  const filter = { recipient: userId };
  if (status === 'unread') filter.readAt = null;
  if (status === 'read') filter.readAt = { $ne: null };
  const total = await Notification.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  // A read action may remove the final row on an unread page; return the nearest valid page.
  const currentPage = Math.min(page, totalPages);
  const notifications = await Notification.find(filter).select(fields).sort({ createdAt: -1, _id: -1 })
    .skip((currentPage - 1) * pageSize).limit(pageSize).lean();
  return {
    notifications: notifications.map(toNotification),
    ...await getUnreadCount(userId),
    pagination: { page: currentPage, pageSize, total, totalPages },
  };
}

export async function getNotification(userId, notificationId) {
  const notification = await Notification.findOne({ _id: notificationId, recipient: userId }).select(fields).lean();
  if (!notification) throw new NotFoundError('This notification is not available in your inbox.');
  return { notification: toNotification(notification) };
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

// Puts a notification back to unread (the recipient's own only).
export async function markAsUnread(userId, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { $set: { readAt: null } },
    { new: true, runValidators: true },
  ).select(fields).lean();
  if (!notification) throw new NotFoundError('This notification is not available in your inbox.');
  return { notification: toNotification(notification) };
}

export async function getUnreadCount(userId) {
  const unreadCount = await Notification.countDocuments({ recipient: userId, readAt: null });
  return { unreadCount };
}

export async function markAllAsRead(userId) {
  return mongoose.connection.transaction(async (session) => {
    const result = await Notification.updateMany(
      { recipient: userId, readAt: null },
      { $set: { readAt: new Date() } },
      { session, runValidators: true },
    );
    return { markedCount: result.modifiedCount };
  });
}
