import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// A stretch of office hours an advisor publishes for one campus day (#98). The block is cut into
// OfficeHourSlot documents of `slotLengthMinutes`; students book slots, never the block itself.
// `date`, `startTime` and `endTime` are what the advisor typed (Cairo wall time); `startsAt` and
// `endsAt` are the matching instants, used for overlap checks and sorting.
const officeHourBlockSchema = new mongoose.Schema(
  {
    advisor: { type: ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    slotLengthMinutes: { type: Number, required: true, min: 5 },
    // A room ("C7.204") or a meeting link.
    location: { type: String, required: true, trim: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
  },
  { timestamps: true }
);

officeHourBlockSchema.index({ advisor: 1, startsAt: 1 });

export const OfficeHourBlock = mongoose.model('OfficeHourBlock', officeHourBlockSchema);
