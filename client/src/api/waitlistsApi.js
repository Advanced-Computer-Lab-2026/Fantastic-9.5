async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', cache: 'no-store', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not reach the waitlists. Try again.');
  return json.data;
}

const jsonBody = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// This term's groups offered to the advising student, with seats and their queue place.
export function getWaitlistOptionsApi(signal) {
  return request('/api/waitlists/me/options', { signal });
}

// The student's waitlist places across terms, newest first.
export function listMyWaitlistsApi(signal) {
  return request('/api/waitlists/me', { signal });
}

export function joinWaitlistApi({ offering, slot }, signal) {
  return request('/api/waitlists', { method: 'POST', signal, ...jsonBody({ offering, slot }) });
}

export function leaveWaitlistApi(entryId, signal) {
  return request(`/api/waitlists/${encodeURIComponent(entryId)}`, { method: 'DELETE', signal });
}

// Ask the Advisor for a group of a course that is not in the schedule yet.
export function requestCourseApi({ offering, slot, note }, signal) {
  return request('/api/waitlists/course-requests', { method: 'POST', signal, ...jsonBody({ offering, slot, note }) });
}

export function withdrawCourseRequestApi(requestId, signal) {
  return request(`/api/waitlists/course-requests/${encodeURIComponent(requestId)}`, { method: 'DELETE', signal });
}
