import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const ref = (model) => ({ type: ObjectId, ref: model, required: true });
const schema = new mongoose.Schema({
  term: ref('AcademicTerm'),
  deadline: { type: Date, required: true },
  supervisors: [ref('User')],
  priority: { type: String, enum: ['hours-first', 'gpa-first'], default: 'hours-first' },
  phase: { type: String, enum: ['open', 'review', 'published'], default: 'open' },
  revision: { type: Number, default: 0 },
  publishedAt: Date,
  publishedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
schema.index({ term: 1 }, { unique: true });
export const BachelorSeason = mongoose.model('BachelorSeason', schema);
