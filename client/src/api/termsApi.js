async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not complete the term request.');
  return json.data;
}

export const getTermsApi = () => request('/api/terms');
export const createTermApi = (body) => request('/api/terms', { method: 'POST', body: JSON.stringify(body) });
export const updateTermApi = (id, body) => request(`/api/terms/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
