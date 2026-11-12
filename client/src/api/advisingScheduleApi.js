async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) {
    const failure = new Error(json?.error?.message || 'Could not update the advising schedule. Try again.');
    failure.details = json?.error?.details ?? [];
    throw failure;
  }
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

// #72 remove a non-mandatory course from the draft.
export const removeDraftCourseApi = (studentId, courseId, expectedVersion) => request(`${base(studentId)}/courses/${encodeURIComponent(courseId)}`, {
  method: 'DELETE', body: JSON.stringify({ expectedVersion }),
});
// #75 a draft course's lecture, tutorial and lab groups with remaining capacity.
export const getCourseSlotsApi = (studentId, courseId, signal) => request(`${base(studentId)}/courses/${encodeURIComponent(courseId)}/slots`, { signal });
// #76 assign / #77 change: `slots` is { lecture?, tutorial?, lab? } → slot ID.
export const assignCourseSlotsApi = (studentId, courseId, slots, expectedVersion) => request(`${base(studentId)}/courses/${encodeURIComponent(courseId)}/slots`, {
  method: 'PUT', body: JSON.stringify({ slots, expectedVersion }),
});
// #78 remove one assigned group.
export const removeCourseSlotApi = (studentId, courseId, slotType, expectedVersion) => request(`${base(studentId)}/courses/${encodeURIComponent(courseId)}/slots/${encodeURIComponent(slotType)}`, {
  method: 'DELETE', body: JSON.stringify({ expectedVersion }),
});
// #79 validation issues of the draft.
export const getDraftValidationApi = (studentId, signal) => request(`${base(studentId)}/validation`, { signal });

export const markReadyForReviewApi = (studentId, expectedVersion) => request(`${base(studentId)}/ready-for-review`, {
  method: 'POST', body: JSON.stringify({ expectedVersion }),
});
export const processAdvisingScheduleApi = (studentId, expectedVersion) => request(`${base(studentId)}/process`, {
  method: 'POST', body: JSON.stringify({ expectedVersion }),
});
export const reopenAdvisingScheduleApi = (studentId, expectedVersion, reason) => request(`${base(studentId)}/reopen`, {
  method: 'POST', body: JSON.stringify({ expectedVersion, reason }),
});
