import mongoose from 'mongoose';
import { relatedRefSchema } from './sharedSchemas.js';

// In-app notification (#5). readAt === null means unread.
const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    readAt: { type: Date, default: null },
    related: { type: relatedRefSchema, default: null },
    // Optional idempotency key so a reminder (#121) or event notification is created once per
    // recipient, e.g. `advisingDeadline:<termId>:<studentId>`.
    dedupeKey: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });

notificationSchema.index(
  { recipient: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);

export const Notification = mongoose.model('Notification', notificationSchema);
