const base = (studentId) => `/api/students/advising/${encodeURIComponent(studentId)}/mandatory-course-removals`;
async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message ?? 'Could not update the removal request. Try again.');
  return json.data;
}
export const getRemovalsApi = (studentId, signal) => request(base(studentId), { signal });
export const requestRemovalApi = (studentId, body) => request(base(studentId), { method: 'POST', body: JSON.stringify(body) });
export const decideRemovalApi = (studentId, requestId, body) => request(`${base(studentId)}/${encodeURIComponent(requestId)}`, {
  method: 'PATCH', body: JSON.stringify(body),
});

// #65 Coordinator list of every removal request, #66 searched by student ID, course code or Advisor name/email.
export function listRemovalRequestsApi({ page, search }, signal) {
  const params = new URLSearchParams({ page });
  if (search) params.set('search', search);
  return fetch(`/api/mandatory-course-removals?${params}`, { credentials: 'include', signal, cache: 'no-store' })
    .then(async (response) => {
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) throw new Error(json?.error?.message ?? 'Could not load the removal requests. Try again.');
      return json.data;
    });
}
