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
    throw new Error(json?.error?.message || `Request failed with status ${response.status}.`);
  }
  return json.data;
}

export function getAdvisingStudentsApi(filters, signal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '') query.set(key, value);
  }
  const suffix = query.size ? `?${query.toString()}` : '';
  return request(`/api/students/advising${suffix}`, { signal });
}

export function getAdvisingStudentDetailsApi(userId) {
  return request(`/api/students/advising/${encodeURIComponent(userId)}`);
}

export function getMandatoryCoursesApi(userId) {
  return request(`/api/students/advising/${encodeURIComponent(userId)}/mandatory-courses`);
}

