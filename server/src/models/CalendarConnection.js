import mongoose from 'mongoose';
import { CALENDAR_CONNECTION_STATUSES, CALENDAR_PROVIDERS } from '../constants/academicRules.js';

const { ObjectId } = mongoose.Schema.Types;

// A student's OAuth link to an external calendar (#116). The platform never requests or stores
// the calendar password: only OAuth tokens, kept encrypted by the service and hidden from queries
// by default. `syncedEvents` remembers which provider event belongs to which weekly meeting so a re-sync
// updates or removes events instead of duplicating them.
const syncedEventSchema = new mongoose.Schema(
  {
    offering: { type: ObjectId, ref: 'CourseOffering', required: true },
    slot: { type: ObjectId, required: true },
    sessionKey: { type: String },
    pending: { type: Boolean },
    providerEventId: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const calendarConnectionSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: CALENDAR_PROVIDERS, required: true },
    googleAccountId: { type: String, select: false },
    syncLeaseId: { type: String, select: false },
    syncLeaseUntil: { type: Date, select: false },
    accountEmail: { type: String, trim: true, lowercase: true },
    accessToken: { type: String, select: false },
    refreshToken: { type: String, select: false },
    tokenExpiresAt: { type: Date },
    scopes: [{ type: String, trim: true }],
    status: { type: String, enum: CALENDAR_CONNECTION_STATUSES, default: 'connected' },
    lastSyncedAt: { type: Date, default: null },
    lastSyncError: { type: String, trim: true, maxlength: 500, default: null },
    syncedEvents: {
      type: [syncedEventSchema],
      validate: {
        validator: (events) => new Set(events.map((event) => event.providerEventId)).size === events.length
          && new Set(events.map((event) => event.sessionKey ?? `${event.offering}:${event.slot}`)).size === events.length,
        message: 'A weekly meeting may track only one unique provider event',
      },
    },
  },
  { timestamps: true }
);

calendarConnectionSchema.pre('validate', function () {
  if (this.status === 'connected' && !this.accessToken && this.isNew) {
    this.invalidate('accessToken', 'A connected calendar needs an OAuth access token');
  }
});

calendarConnectionSchema.index({ user: 1, provider: 1 }, { unique: true });

export const CalendarConnection = mongoose.model('CalendarConnection', calendarConnectionSchema);
