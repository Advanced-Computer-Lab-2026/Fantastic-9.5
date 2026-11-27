async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load the slot-change requests. Try again.');
  return json.data;
}

// #43 list, #44 search (student ID, student name or course code), #45 filters: status, advisor (user ID), course (course ID) and submission from/to (YYYY-MM-DD).
export function listSlotChangeRequestsApi({ page, filters = {} }, signal) {
  const params = new URLSearchParams({ page });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  return request(`/api/slot-change-requests?${params}`, { signal, cache: 'no-store' });
}

// #46 one request's details.
export function getSlotChangeRequestApi(requestId, signal) {
  return request(`/api/slot-change-requests/${encodeURIComponent(requestId)}`, { signal, cache: 'no-store' });
}

export function listOwnSlotRequestsApi(page, signal) {
  return request('/api/slot-change-requests/me?page=' + page, { signal, cache: 'no-store' });
}
export function withdrawOwnSlotRequestApi(id, signal) {
  return request('/api/slot-change-requests/me/' + encodeURIComponent(id) + '/withdraw', { method: 'PATCH', signal });
}
