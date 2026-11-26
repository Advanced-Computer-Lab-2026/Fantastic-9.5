async function request(path, options = {}) {
  const response = await fetch(`/api/offerings${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) {
    const message = json?.error?.message || 'Could not complete the course offering request.';
    const details = Array.isArray(json?.error?.details) && json.error.details.length
      ? ` ${json.error.details.join(' ')}`
      : '';
    throw new Error(`${message}${details}`);
  }
  return json.data;
}

const send = (method, body) => ({ method, body: JSON.stringify(body) });
const id = encodeURIComponent;

export const listOfferingsApi = (filters) => request(`?${new URLSearchParams(filters)}`);
export const getCourseRequirementsApi = (courseId) => request(`/course-requirements/${id(courseId)}`);
export const createOfferingApi = (body) => request('', send('POST', body));
export const updateOfferingApi = (offeringId, body) => request(`/${id(offeringId)}`, send('PATCH', body));
export const setPublicationApi = (offeringId, isPublished) => request(`/${id(offeringId)}/publication`, send('PATCH', { isPublished }));
export const deleteOfferingApi = (offeringId) => request(`/${id(offeringId)}`, { method: 'DELETE' });
export const addSlotApi = (offeringId, body) => request(`/${id(offeringId)}/slots`, send('POST', body));
export const updateSlotApi = (offeringId, slotId, body) => request(`/${id(offeringId)}/slots/${id(slotId)}`, send('PATCH', body));
export const deleteSlotApi = (offeringId, slotId) => request(`/${id(offeringId)}/slots/${id(slotId)}`, { method: 'DELETE' });
export const duplicateOfferingsApi = (sourceTermId, targetTermId) => request('/duplicate', send('POST', { sourceTermId, targetTermId }));

export const listInstructorSuggestionsApi = () => request('/instructors');
