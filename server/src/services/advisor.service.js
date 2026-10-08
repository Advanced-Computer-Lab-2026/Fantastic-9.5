// #11–#13 manage membership for existing advisor accounts and email each change.
import { User } from '../models/User.js';
import { AdvisorProfile } from '../models/AdvisorProfile.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendEmail } from './email.service.js';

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

async function notifyMembership(user, profile) {
  const event = profile.removedAt == null ? 'added' : 'removed';
  const changedAt = new Date(event === 'added' ? profile.addedAt : profile.removedAt).toISOString();
  const notification = { event, changedAt, status: 'sent' };
  try {
    await sendEmail({ to: user.email,
      subject: `GUC advising system: you have been ${event}`,
      text: `You have been ${event} ${event === 'added' ? 'to' : 'from'} the GUC advising system.\n\n`
        + (event === 'removed' ? 'Your previous schedule activity and current student assignments have been preserved.\n\n' : '')
        + 'If you have questions, contact your Coordinator.',
      idempotencyKey: `advisor-membership/${profile._id}/${event}/${changedAt}`,
    });
  } catch {
    // Email is an external side effect: never undo a successful membership change.
    notification.status = 'failed';
    notification.message = 'The membership change is saved, but the email could not be sent. Retry the email or contact an administrator.';
  }
  return { ...advisorDetails(user, profile), emailNotification: notification };
}

export async function retryMembershipEmail(email, input, actor) {
  const user = await findAdvisor(email, actor);
  const { event, changedAt } = input;
  const profile = await AdvisorProfile.findOne({ user: user._id }).lean();
  const currentEvent = profile?.removedAt == null ? 'added' : 'removed';
  const currentDate = profile && (currentEvent === 'added' ? profile.addedAt : profile.removedAt);
  if (!currentDate || currentEvent !== event || new Date(currentDate).toISOString() !== changedAt) {
    throw new ConflictError('This advisor’s membership changed. Look up their email again before retrying the email.');
  }
  return notifyMembership(user, profile);
}

export async function lookupAdvisor(email, actor) {
  const user = await findAdvisor(email, actor);
  const profile = await AdvisorProfile.findOne({ user: user._id }).lean();
  return advisorDetails(user, profile);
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
