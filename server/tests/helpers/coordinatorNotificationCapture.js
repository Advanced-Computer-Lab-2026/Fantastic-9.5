import mongoose from 'mongoose';
import { Notification } from '../../src/models/Notification.js';
import { User } from '../../src/models/User.js';

export function captureCoordinatorNotifications(t, coordinatorId) {
  const previousReadyState = mongoose.connection.readyState;
  mongoose.connection.readyState = 1;
  t.after(() => { mongoose.connection.readyState = previousReadyState; });

  const notifications = [];
  t.mock.method(User, 'find', (filter) => {
    if (filter.role !== 'coordinator' || filter.isActive !== true) {
      throw new Error('Coordinator notification lookup must target active Coordinators.');
    }
    const chain = { select: () => chain, lean: async () => [{ _id: coordinatorId }] };
    return chain;
  });
  t.mock.method(Notification, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options.upsert || !options.setDefaultsOnInsert) {
      throw new Error('Coordinator notifications must use deduplicated upserts.');
    }
    notifications.push({
      recipient: String(filter.recipient),
      dedupeKey: filter.dedupeKey,
      ...update.$setOnInsert,
    });
    return { _id: `notification-${notifications.length}`, ...update.$setOnInsert };
  });
  return notifications;
}
