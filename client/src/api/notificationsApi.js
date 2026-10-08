async function request(path, options = {}) {
  const response = await fetch(path, { credentials: 'include', ...options });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Notifications are unavailable right now. Please try again.');
  }
  if (!response.ok || !result.ok) {
    throw new Error(result?.error?.message || 'The notification request failed. Please try again.');
  }
  return result.data;
}

export function getNotificationsApi(page, status, signal) {
  const query = new URLSearchParams({ page, status });
  return request(`/api/notifications?${query}`, { signal });
}

export function markNotificationReadApi(id, signal) {
  return request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', signal });
}
