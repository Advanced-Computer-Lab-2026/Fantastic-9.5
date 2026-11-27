const base = (studentId) => `/api/students/advising/${encodeURIComponent(studentId)}/mandatory-course-removals`;
const directory = '/api/mandatory-course-removals';

async function request(url, { failureMessage = 'Could not update the removal request. Try again.', ...options } = {}) {
  const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message ?? failureMessage);
  return json.data;
}
export const getRemovalsApi = (studentId, signal) => request(base(studentId), { signal });
export const requestRemovalApi = (studentId, body) => request(base(studentId), { method: 'POST', body: JSON.stringify(body) });
export const decideRemovalApi = (studentId, requestId, body) => request(`${base(studentId)}/${encodeURIComponent(requestId)}`, {
  method: 'PATCH', body: JSON.stringify(body),
});

export function listRemovalRequestsApi({ page, filters }, signal) {
  const params = new URLSearchParams({ page });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  return request(`${directory}?${params}`, { signal, cache: 'no-store', failureMessage: 'Could not load the removal requests. Try again.' });
}

export function getRemovalRequestApi(requestId, signal) {
  return request(`${directory}/${encodeURIComponent(requestId)}`, {
    signal, cache: 'no-store', failureMessage: 'Could not load the removal request. Try again.',
  });
}
