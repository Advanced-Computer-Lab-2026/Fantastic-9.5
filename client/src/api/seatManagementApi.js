async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', cache: 'no-store', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load seat management. Try again.');
  return json.data;
}

const groupPath = (offeringId, slotId) => `/api/seat-management/offerings/${encodeURIComponent(offeringId)}/groups/${encodeURIComponent(slotId)}`;

// This term's offerings with each group's seats, waitlist size and graduating students waiting (Coordinator).
export function listSeatOfferingsApi(signal) {
  return request('/api/seat-management/offerings', { signal });
}

// One group: who receives the next freed seat, each enrolled student's option, the waitlist and move history.
export function getSeatGroupApi(offeringId, slotId, signal) {
  return request(groupPath(offeringId, slotId), { signal });
}

// { offering, fromSlot, student, action: 'moved' | 'removed', toSlot, beneficiaryEntry, reason }
export function moveForPriorityApi(body, signal) {
  return request('/api/seat-management/moves', { method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
