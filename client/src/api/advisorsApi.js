async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }
  if (!response.ok || !json.ok) {
    const error = new Error(json.error?.message || 'Could not update advising membership. Please try again.');
    error.status = response.status;
    throw error;
  }
  return json.data;
}

export function lookupAdvisorApi(email, signal) {
  return request(`/api/advisors/lookup?${new URLSearchParams({ email })}`, { signal });
}

export function addAdvisorApi(email, signal) {
  return request('/api/advisors', { method: 'POST', body: JSON.stringify({ email }), signal });
}

export function removeAdvisorApi(email, signal) {
  return request('/api/advisors/remove', { method: 'PATCH', body: JSON.stringify({ email }), signal });
}

export function getEligibleAdvisorsApi(signal) {
  return request('/api/advisors', { signal });
}

export function retryAdvisorEmailApi(email, notification, signal) {
  return request('/api/advisors/notify', { method: 'POST',
    body: JSON.stringify({ email, event: notification.event, changedAt: notification.changedAt }), signal });
}
