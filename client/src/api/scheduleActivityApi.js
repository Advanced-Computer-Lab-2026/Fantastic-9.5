async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load the schedule history.');
  return json.data;
}

// #123: all advising students (no studentId) or one student's history.
export function getScheduleActivityApi({ studentId, page }, signal) {
  const base = studentId ? `/api/schedule-activity/students/${encodeURIComponent(studentId)}` : '/api/schedule-activity';
  return request(`${base}?page=${page}`, { signal, cache: 'no-store' });
}
