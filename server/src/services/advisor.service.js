// #11–#13 manage membership for existing advisor accounts and notify them of each change.
import { User } from '../models/User.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendEmail } from './email.service.js';
import { createNotification } from './notification.service.js';
import { matchEveryWord } from '../utils/search.js';

const SEARCH_LIMIT = 200; // a safety cap; the dropdown scrolls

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

// Notify through both channels after the membership change commits.
async function notifyMembership(user, profile) {
  const event = profile.removedAt == null ? 'added' : 'removed';
  const changedAt = new Date(event === 'added' ? profile.addedAt : profile.removedAt).toISOString();
  const title = `GUC advising system: you have been ${event}`;
  const message = `You have been ${event} ${event === 'added' ? 'to' : 'from'} the GUC advising system.\n\n`
    + (event === 'removed' ? 'Your previous schedule activity and current student assignments have been preserved.\n\n' : '')
    + 'If you have questions, contact your Coordinator.';
  const [result, email] = await Promise.allSettled([
    createNotification({ recipient: user._id, title, message }),
    sendEmail({ to: user.email, subject: title, text: message }),
  ]);
  return {
    ...advisorDetails(user, profile),
    notification: { event, changedAt, emailStatus: email.status === 'fulfilled' ? 'sent' : 'failed', status: result.status === 'fulfilled' ? 'sent' : 'failed' },
  };
}

export async function lookupAdvisor(email, actor) {
  const user = await findAdvisor(email, actor);
  const profile = await AdvisorProfile.findOne({ user: user._id }).lean();
  return advisorDetails(user, profile);
}

// The Manage advisors dropdown: every advisor account (empty search) or those whose name or GUC email
// matches every typed word, with their current membership, so the Coordinator can pick one from a list.
export async function searchAdvisors(text, actor) {
  if (actor?.role !== 'coordinator') {
    throw new ForbiddenError('Only Coordinators can manage advising membership.');
  }
  const match = await matchEveryWord(text, (pattern) => ({ $or: [{ fullName: pattern }, { email: pattern }] }));
  const users = await User.find({ role: 'advisor', ...match }).select('fullName email isActive')
    .sort({ fullName: 1, email: 1 }).limit(SEARCH_LIMIT).lean();
  const profiles = users.length ? await AdvisorProfile.find({ user: { $in: users.map((user) => user._id) } }).lean() : [];
  const profileOf = new Map(profiles.map((profile) => [String(profile.user), profile]));
  return { advisors: users.map((user) => advisorDetails(user, profileOf.get(String(user._id))).advisor) };
}

export async function listEligibleAdvisors(actor) {
  if (actor?.role !== 'coordinator') {
    throw new ForbiddenError('Only Coordinators can choose advisors for assignment.');
  }
  const profiles = await AdvisorProfile.find({ removedAt: null })
    .select('user')
    .populate({ path: 'user', match: { role: 'advisor', isActive: true }, select: 'fullName email' })
    .lean();
  const advisors = profiles.filter((profile) => profile.user).map(({ user }) => ({
    userId: String(user._id), fullName: user.fullName, email: user.email,
  })).sort((left, right) => left.fullName.localeCompare(right.fullName));
  return { advisors };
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
  return notifyMembership(user, profile);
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
  return notifyMembership(user, profile);
}
