async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  let json;
  try {
    const text = await response.text();
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }

  if (!response.ok || !json.ok) {
    throw new Error(json?.error?.message || 'Could not load student preferences. Please try again.');
  }
  return json.data;
}

export function getStudentPreferencesApi(studentId, signal) {
  return request(`/api/preferences/${encodeURIComponent(studentId)}`, { signal });
}

