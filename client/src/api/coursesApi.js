async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) {
    const message = json?.error?.message || 'Could not complete the catalogue request.';
    const details = Array.isArray(json?.error?.details) && json.error.details.length
      ? `: ${json.error.details.join(' | ')}`
      : '';
    throw new Error(`${message}${details}`);
  }
  return json.data;
}

export const getCoursesApi = (params) => request(`/api/courses?${new URLSearchParams(params)}`);
export const getCourseApi = (id, signal) => request(`/api/courses/${encodeURIComponent(id)}`, { signal });
export const createCourseApi = (body) => request('/api/courses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const updateCourseApi = (id, body) => request(`/api/courses/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const deleteCourseApi = (id) => request(`/api/courses/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const importCoursesApi = (file) => {
  const form = new FormData();
  form.append('file', file);
  return request('/api/courses/import', { method: 'POST', body: form });
};
