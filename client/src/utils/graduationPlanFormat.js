// Pure helpers for graduation plans (#103, #110, #114). No fetch, no React.
const SEASON_LABELS = { winter: 'Winter', spring: 'Spring', summer: 'Summer' };

export const termKey = (term) => `${term.academicYear}:${term.season}`;
export const termLabel = (term) => `${SEASON_LABELS[term.season]} ${term.academicYear}`;
export const seasonLabel = (season) => SEASON_LABELS[season];
export const seasonsLabel = (seasons) => seasons.map((season) => SEASON_LABELS[season]).join(', ');

// Submitted-plan statuses (#110) with their badge styles and Icon names.
export const PLAN_STATUS = {
  awaiting_decision: { label: 'Awaiting decision', badge: 'badge-butter', icon: 'clock' },
  accepted: { label: 'Accepted', badge: 'badge-mint', icon: 'check' },
  rejected: { label: 'Returned', badge: 'badge-cloud', icon: 'undo' },
};
export const formatPlanDate = (value) => (value ? new Date(value).toLocaleDateString() : 'Not recorded');

// Why a failed course cannot be placed (#108), as the Advisor picks it on the request.
export const EXIT_EXAM_REASONS = {
  notOffered: 'Not offered in an upcoming Winter, Spring or Summer term',
  noValidPlacement: 'No valid placement remains before graduation',
  other: 'Other reason',
};

// Exit-exam branch on the plan line (#108, #109, #115): label and Icon name per request status.
export const EXIT_EXAM_STATUS = {
  none: { label: 'Available', icon: 'plus', badge: 'badge-cloud' },
  pending: { label: 'Pending', icon: 'clock', badge: 'badge-butter' },
  approved: { label: 'Approved', icon: 'check', badge: 'badge-mint' },
  rejected: { label: 'Rejected', icon: 'close', badge: 'badge-coral' },
};
