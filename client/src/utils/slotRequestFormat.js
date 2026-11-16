import { capitalize, timeLabel } from './scheduleFormat.js';

export const SLOT_REQUEST_STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' };
export const SLOT_REQUEST_STATUS_BADGES = { pending: 'badge-butter', approved: 'badge-mint', rejected: 'badge-cloud', withdrawn: 'badge-cloud' };

// "Lecture group 2" for a request row.
export const componentLabel = (request) => `${capitalize(request.slotType)}${request.currentGroup ? ` group ${request.currentGroup.groupNumber}` : ''}`;

// "Sat 08:15–09:45 (H1), Mon 10:00–11:30 (T2)" for a group's weekly sessions.
export const sessionsText = (sessions = []) => sessions
  .map((session) => `${capitalize(session.day).slice(0, 3)} ${timeLabel(session.startMinute)}–${timeLabel(session.endMinute)} (${session.room})`).join(', ');

export const formatDateTime = (value) => new Date(value).toLocaleString();
export const formatDay = (value) => new Date(`${value}T00:00:00`).toLocaleDateString();
