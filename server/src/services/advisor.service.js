// #11–#12 manage membership for existing advisor accounts. Email delivery (#13) follows separately.
import { User } from '../models/User.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

async function findAdvisor(email, actor) {
  if (actor?.role !== 'coordinator') {
    throw new ForbiddenError('Only Coordinators can manage advising membership.');
  }
  const user = await User.findOne({ email, role: 'advisor' })
    .select('fullName email isActive').lean();
  if (!user) {
    throw new NotFoundError('No advisor account matches this email. Check the address or contact an administrator.');
  }
  return user;
}

function advisorDetails(user, profile) {
  return {
    advisor: {
      userId: String(user._id),
      fullName: user.fullName,
      email: user.email,
      isActive: user.isActive,
      isInAdvisingSystem: Boolean(profile && profile.removedAt == null),
      addedAt: profile?.addedAt ?? null,
      removedAt: profile?.removedAt ?? null,
    },
  };
}

export async function lookupAdvisor(email, actor) {
  const user = await findAdvisor(email, actor);
  const profile = await AdvisorProfile.findOne({ user: user._id }).lean();
  return advisorDetails(user, profile);
}

export async function addAdvisor(email, actor) {
  const user = await findAdvisor(email, actor);
  if (!user.isActive) {
    throw new ConflictError('This advisor account is deactivated. Ask an administrator to activate it before adding the advisor.');
  }
  const existing = await AdvisorProfile.findOne({ user: user._id }).lean();
  if (existing && existing.removedAt == null) {
    throw new ConflictError('This advisor is already in the advising system. Look up their email again to refresh their membership.');
  }

  let profile;
  if (existing) {
    profile = await AdvisorProfile.findOneAndUpdate(
      { user: user._id, removedAt: existing.removedAt },
      { $set: { addedAt: new Date(), removedAt: null } },
      { new: true, runValidators: true },
    );
    if (!profile) {
      throw new ConflictError('This advisor’s membership changed. Look up their email again before adding them.');
    }
  } else {
    try {
      profile = await AdvisorProfile.create({ user: user._id, addedAt: new Date(), removedAt: null });
    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictError('This advisor’s membership changed. Look up their email again before adding them.');
      }
      throw error;
    }
  }
  return advisorDetails(user, profile);
}

export async function removeAdvisor(email, actor) {
  const user = await findAdvisor(email, actor);
  // A conditional update preserves the first removal timestamp and all student/history references.
  const profile = await AdvisorProfile.findOneAndUpdate(
    { user: user._id, removedAt: null },
    { $set: { removedAt: new Date() } },
    { new: true, runValidators: true },
  );
  if (!profile) {
    throw new ConflictError('This advisor is not in the advising system. Look up their email again to refresh their membership.');
  }
  return advisorDetails(user, profile);
}
