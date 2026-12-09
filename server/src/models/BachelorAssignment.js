import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  season: { type: ObjectId, ref: 'BachelorSeason', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  project: { type: ObjectId, ref: 'BachelorProject', default: null },
  rank: { type: Number, default: null },
  explanation: { type: String, required: true },
  audit: [{
    from: { type: ObjectId, ref: 'BachelorProject' },
    to: { type: ObjectId, ref: 'BachelorProject' },
    reason: { type: String, required: true, maxlength: 500 },
    coordinator: { type: ObjectId, ref: 'User', required: true },
    at: { type: Date, required: true },
  }],
}, { timestamps: true });
schema.index({ season: 1, student: 1 }, { unique: true });
schema.index({ season: 1, project: 1 });
export const BachelorAssignment = mongoose.model('BachelorAssignment', schema);
