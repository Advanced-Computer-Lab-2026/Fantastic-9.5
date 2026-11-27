export const decisionLabels = {
  pending: 'Awaiting Coordinator review',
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
  awaiting: 'Awaiting payment choice',
  paid: 'Paid',
  deferred: 'Deferred to next installment',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'Africa/Cairo' });

export const formatExtraHoursCost = (piastres) => money.format(piastres / 100);
// The same EGP format for amounts the server already sends in pounds (`amountEgp`).
export const formatEgp = (pounds) => money.format(Number(pounds ?? 0));
export const formatExtraHoursDate = (value) => value ? date.format(new Date(value)) : 'Unavailable';
