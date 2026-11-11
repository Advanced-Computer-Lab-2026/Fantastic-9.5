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
    throw new Error(`Server returned an invalid response (HTTP ${response.status}). Please check server logs.`);
  }

  if (!response.ok || json.ok === false) {
    const error = new Error(json?.error?.message || `Request failed with status ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return json.data;
}

export function getStudentsApi(filters, signal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '') query.set(key, value);
  }
  const suffix = query.size ? `?${query.toString()}` : '';
  return request(`/api/students${suffix}`, { signal });
}

export function getStudentDetailsApi(userId, signal) {
  return request(`/api/students/${encodeURIComponent(userId)}`, { signal });
}

export function getAcademicHistoryApi(userId, signal) {
  return request(`/api/students/${encodeURIComponent(userId)}/academic-history`, { signal, cache: 'no-store' });
}

export function getTranscriptApi(userId, academicYear, signal) {
  const query = new URLSearchParams({ academicYear });
  return request(`/api/students/${encodeURIComponent(userId)}/transcript?${query}`, { signal, cache: 'no-store' });
}

export function assignAdvisorApi(userId, advisorId, expectedAdvisorId, signal) {
  return request(`/api/students/${encodeURIComponent(userId)}/advisor`, {
    method: 'PATCH', body: JSON.stringify({ advisorId, expectedAdvisorId }), signal,
  });
}

export function setStudentAccountStatusApi(userId, isActive) {
  return request(`/api/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export function advisingWorkApi(path, method = 'GET', body, signal) {
  return request('/api/students/' + path, { method, signal, body: body === undefined ? undefined : JSON.stringify(body) });
}
