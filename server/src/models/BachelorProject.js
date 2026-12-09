import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const text = (maxlength, required = false) => ({ type: String, trim: true, maxlength, required });
const schema = new mongoose.Schema({
  season: { type: ObjectId, ref: 'BachelorSeason', required: true },
  supervisor: { type: ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
  title: text(140, true), topic: text(100, true), summary: text(320), description: text(6000),
  objectives: text(3000), deliverables: text(3000), skills: [text(80)], resources: text(3000),
  majors: [text(30)], minimumHours: { type: Number, min: 0, max: 300, default: 0 },
  requiredCourses: [{ type: ObjectId, ref: 'Course' }],
  recommendedCourses: [{ type: ObjectId, ref: 'Course' }],
  maximumGpa: { type: Number, min: 0.7, max: 5 },
  capacity: { type: Number, min: 1, max: 100, required: true },
}, { timestamps: true });
schema.index({ season: 1, status: 1 });
schema.index({ season: 1, supervisor: 1 });
export const BachelorProject = mongoose.model('BachelorProject', schema);
