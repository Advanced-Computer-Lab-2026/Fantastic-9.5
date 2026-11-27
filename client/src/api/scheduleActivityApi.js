async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load the schedule processing history.');
  return json.data;
}

// #123: all advising students (no studentId) or one student's history.
// #124/#125: optional action, from/to (YYYY-MM-DD) and search.
export function getScheduleActivityApi({ studentId, page, filters = {} }, signal) {
  const params = new URLSearchParams({ page });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  const base = studentId ? `/api/schedule-activity/students/${encodeURIComponent(studentId)}` : '/api/schedule-activity';
  return request(`${base}?${params}`, { signal, cache: 'no-store' });
}

export async function exportScheduleActivityApi({ studentId, page = 1, filters = {} }) {
  const params = new URLSearchParams({ page: String(page) });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  const base = studentId ? `/api/schedule-activity/students/${encodeURIComponent(studentId)}/export` : '/api/schedule-activity/export';
  const response = await fetch(`${base}?${params}`, { credentials: 'include' });
  if (!response.ok) throw new Error('Could not export schedule processing history.');
  return response.blob();
}
