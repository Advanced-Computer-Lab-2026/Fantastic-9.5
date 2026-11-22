export const decisionLabels = {
  pending: 'Pending Coordinator Review',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export const settlementOptionLabels = {
  unchosen: 'No option chosen',
  payNow: 'Pay now',
  deferred: 'Next installment',
};

export const settlementStatusLabels = {
  awaiting: 'Awaiting Payment Choice',
  paid: 'Paid',
  deferred: 'Deferred to Next Installment',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'Africa/Cairo' });

export const formatExtraHoursCost = (piastres) => money.format(piastres / 100);
export const formatExtraHoursDate = (value) => value ? date.format(new Date(value)) : 'Unavailable';
