async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not load or save your preferences. Please try again.');
  return json.data;
}

export function getMyPreferencesApi(signal) {
  return request('/api/preferences/me', { signal });
}

export function saveMyPreferencesApi(body) {
  return request('/api/preferences/me', { method: 'PUT', body: JSON.stringify(body) });
}

// Schedule Copilot C1: suggested preferences from the student's own words. Nothing is saved.
export function interpretPreferencesApi(text) {
  return request('/api/preferences/me/interpret', { method: 'POST', body: JSON.stringify({ text }) });
}
