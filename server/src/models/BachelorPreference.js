import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  season: { type: ObjectId, ref: 'BachelorSeason', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  choices: [{ type: ObjectId, ref: 'BachelorProject' }],
  submittedChoices: [{ type: ObjectId, ref: 'BachelorProject' }],
  submittedAt: Date,
}, { timestamps: true });
schema.index({ season: 1, student: 1 }, { unique: true });
schema.index({ season: 1, submittedAt: 1 });
export const BachelorPreference = mongoose.model('BachelorPreference', schema);
