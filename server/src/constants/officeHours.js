// Office hours booking (#98). Shared by the models, validation and services.
export const OFFICE_HOUR_SLOT_STATUSES = ['free', 'booked', 'blocked'];
// Why an advisor closed a slot: a tutorial they teach, a locked slot, or anything else.
export const OFFICE_HOUR_BLOCK_REASONS = ['tutorial', 'locked', 'other'];
export const OFFICE_HOUR_SLOT_LENGTHS = [10, 15, 20, 30, 45, 60];
export const OFFICE_HOUR_TOPIC_MAX_LENGTH = 200;
export const OFFICE_HOUR_LOCATION_MAX_LENGTH = 200;
// One block may not run past this many slots, so a typo in the times cannot create hundreds.
export const OFFICE_HOUR_MAX_SLOTS_PER_BLOCK = 48;
