async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not load or save your preferences. Please try again.');
  return json.data;
}

export function getMyPreferencesApi(term, signal) {
  return request(`/api/preferences/me${term ? `?${new URLSearchParams({ term })}` : ''}`, { signal });
}

export function saveMyPreferencesApi(body) {
  return request('/api/preferences/me', { method: 'PUT', body: JSON.stringify(body) });
}
