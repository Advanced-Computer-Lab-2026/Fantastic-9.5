// Formatting shared by the office-hours pages (#98). Times are always shown in Cairo time.
const TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const CAMPUS_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });

export const formatSlotTime = (value) => TIME.format(new Date(value));
export const formatSlotRange = (from, to) => `${formatSlotTime(from)}–${formatSlotTime(to)}`;
// '2027-03-14' → 'Sunday 14 March 2027'. Noon UTC keeps the date the same in Cairo.
export const formatCampusDay = (day) => DAY.format(new Date(`${day}T12:00:00Z`));
// Today's campus date as 'YYYY-MM-DD', for date inputs.
export const campusToday = () => CAMPUS_DAY.format(new Date());

// How each slot state reads in the grid.
export const SLOT_STATES = {
  free: { label: 'Free', mark: '' },
  selected: { label: 'Selected', mark: '' },
  booked: { label: 'Booked', mark: '●' },
  mine: { label: 'Your booking', mark: '★' },
  tutorial: { label: 'Tutorial', mark: 'T' },
  locked: { label: 'Locked', mark: '✕' },
  other: { label: 'Unavailable', mark: '–' },
  past: { label: 'Past', mark: '' },
  clash: { label: 'You\'re busy', mark: '' },
};

export const BLOCK_REASONS = [
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'locked', label: 'Locked' },
  { value: 'other', label: 'Unavailable' },
];

// The grid state of a slot from the API: its block reason when blocked, `mine` for the viewer's own booking,
// `past` once it has started.
export function slotState(slot, now = Date.now()) {
  if (slot.mine) return 'mine';
  if (Date.parse(slot.startsAt) <= now) return 'past';
  if (slot.status === 'blocked') return slot.blockReason ?? 'other';
  return slot.status;
}

// A student's booking limits; keep in step with OFFICE_HOURS_MAX_* in server/src/constants/officeHours.js,
// which enforces them. Bookings that have not ended yet count.
export const OFFICE_HOURS_LIMITS = { upcoming: 3, perAdvisor: 1 };

const BOOKING_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' });
// "Fri 11 Dec, 11:15–11:30" for a booking.
export const formatBookingWhen = (booking) =>
  `${BOOKING_DAY.format(new Date(booking.startsAt))}, ${formatSlotRange(booking.startsAt, booking.endsAt)}`;
