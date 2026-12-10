// Office hours booking (#98): advisors publish and block slots, students book them.
// Bookings (my list, cancel, .ics) live in officeHoursBookingsApi.js.
const BASE = '/api/office-hours';

async function request(endpoint, options = {}) {
  const response = await fetch(BASE + endpoint, { credentials: 'include', cache: 'no-store', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) {
    const error = new Error(json?.error?.message || 'Could not reach office hours. Try again.');
    error.status = response.status;
    throw error;
  }
  return json.data;
}

const jsonBody = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Advisor: publish a block of office hours { date, startTime, endTime, slotLengthMinutes, location }.
export function publishBlockApi(block, signal) {
  return request('/blocks', { method: 'POST', signal, ...jsonBody(block) });
}

// Advisor: my upcoming blocks with their slots (booked slots include the student and topic).
export function listMyBlocksApi(signal) {
  return request('/blocks/mine', { signal });
}

export function deleteBlockApi(blockId, signal) {
  return request(`/blocks/${encodeURIComponent(blockId)}`, { method: 'DELETE', signal });
}

// Advisor: mark one slot, or the range from `slotId` to `toSlot`, as { status: 'blocked', reason } or { status: 'free' }.
export function setSlotBlockApi(slotId, { status, reason, toSlot }, signal) {
  return request(`/slots/${encodeURIComponent(slotId)}/block`, { method: 'PATCH', signal, ...jsonBody({ status, reason, toSlot }) });
}

// Student: advisors who have upcoming office hours.
export function listOfficeHourAdvisorsApi(signal) {
  return request('/advisors', { signal });
}

// One advisor's slots on one campus day ('YYYY-MM-DD').
export function listSlotsApi(advisor, date, signal) {
  const query = new URLSearchParams({ advisor, date });
  return request(`/slots?${query}`, { signal });
}

// Student: book a free slot. Fails with status 409 when someone else took it first.
export function bookSlotApi(slotId, topic, signal) {
  return request(`/slots/${encodeURIComponent(slotId)}/book`, { method: 'POST', signal, ...jsonBody({ topic }) });
}

// The calendar invite for a booking (served by the bookings routes).
export const bookingInviteUrl = (bookingId) => `${BASE}/bookings/${encodeURIComponent(bookingId)}/ics`;
