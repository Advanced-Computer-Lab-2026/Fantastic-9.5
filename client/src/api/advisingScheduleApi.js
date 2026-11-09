async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not update the advising schedule. Try again.');
  return json.data;
}

const base = (studentId) => `/api/students/advising/${encodeURIComponent(studentId)}/schedule-draft`;
export const getAdvisingDraftApi = (studentId, signal) => request(base(studentId), { signal });
export const createAdvisingDraftApi = (studentId) => request(base(studentId), { method: 'POST', body: '{}' });
export const selectMandatoryCoursesApi = (studentId, courseIds, expectedVersion) => request(`${base(studentId)}/mandatory-courses`, {
  method: 'PUT', body: JSON.stringify({ courseIds, expectedVersion }),
});
export const addEligibleCourseApi = (studentId, courseId, expectedVersion) => request(`${base(studentId)}/courses/${encodeURIComponent(courseId)}`, {
  method: 'POST', body: JSON.stringify({ expectedVersion }),
});
