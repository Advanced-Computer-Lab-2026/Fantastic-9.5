export const REMOVAL_STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
export const REMOVAL_STATUS_BADGES = { pending: 'badge-waiting', approved: 'badge-mint', rejected: 'badge-coral' };
export const REMOVAL_REASON_LABELS = {
  makeup1: 'First makeup',
  makeup2: 'Second makeup',
  completedHours: 'Completed-hours deferral',
  restrictedPair: 'Restricted-pair deferral',
};

const REASON_CATEGORIES = { incorrectDesignation: 'Incorrect mandatory designation', deferral: 'Deferral' };
const campusTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' });

export const removalBasis = ({ reasonType, reasonCategory }) =>
  REMOVAL_REASON_LABELS[reasonType] ?? REASON_CATEGORIES[reasonCategory] ?? 'Not specified';
export const formatRemovalTimestamp = (value) => value ? campusTime.format(new Date(value)) : '—';
