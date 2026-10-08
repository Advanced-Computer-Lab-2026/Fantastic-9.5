import mongoose from 'mongoose';

// Membership in the advising system (#11, #12). Advisors are seeded Users; adding
// sets addedAt and clears removedAt, removing sets removedAt. Advisees live on
// StudentProfile.currentAdvisor and AdvisorAssignment, not here.
const advisorProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    addedAt: { type: Date, default: Date.now },
    removedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

advisorProfileSchema.virtual('isInAdvisingSystem').get(function () {
  return this.removedAt == null;
});

export const AdvisorProfile = mongoose.model('AdvisorProfile', advisorProfileSchema);
