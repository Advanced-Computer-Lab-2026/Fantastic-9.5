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

export function getStudentScheduleApi(studentId, signal) {
  return request(`/api/schedules/students/${encodeURIComponent(studentId)}`, { signal });
}
