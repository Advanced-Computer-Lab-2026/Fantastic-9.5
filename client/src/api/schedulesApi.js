async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not complete the schedule request. Please try again.');
  return json.data;
}

export function getGroupOptionsApi(studentId, term, signal) {
  const query = term ? `?${new URLSearchParams({ term })}` : '';
  return request(`/api/schedules/students/${encodeURIComponent(studentId)}/group-options${query}`, { signal });
}

export function assignGroupApi(studentId, body) {
  return request(`/api/schedules/students/${encodeURIComponent(studentId)}/group`, { method: 'PUT', body: JSON.stringify(body) });
}

export function getMyScheduleApi(signal) {
  return request('/api/schedules/me', { signal });
}

export function getSwapOptionsApi(signal) {
  return request('/api/schedules/me/swap-options', { signal });
}

// #35: the swap-request view (current group + schedule, eligible groups, active request).
export function getSwapRequestApi(signal) {
  return request('/api/schedules/me/swap-request', { signal });
}

export function createSwapRequestApi(groupNumbers) {
  return request('/api/schedules/me/swap-request', { method: 'POST', body: JSON.stringify({ groupNumbers }) });
}

// #39 withdraws the student's own open request; no identifier, only the session.
export function withdrawSwapRequestApi() {
  return request('/api/schedules/me/swap-request', { method: 'DELETE' });
}

// #36: open whole-schedule swap requests the student can complete, fully anonymous.
export function getSwapCandidatesApi(signal) {
  return request('/api/schedules/me/swap-requests', { signal });
}

// #38: my own whole-schedule swap requests with their group details and statuses.
export function getSwapRequestHistoryApi(signal) {
  return request('/api/schedules/me/swap-request-history', { signal });
}

// #37: completes an eligible open request; the session user is the only identity.
export function completeSwapRequestApi(requestId) {
  return request(`/api/schedules/me/swap-requests/${encodeURIComponent(requestId)}/complete`, { method: 'POST' });
}

export function getStudentScheduleApi(studentId, signal) {
  return request(`/api/schedules/students/${encodeURIComponent(studentId)}`, { signal });
}
