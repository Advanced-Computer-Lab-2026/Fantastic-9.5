export const NOTIFICATIONS_CHANGED = 'notifications-changed';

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

export async function getNotificationsApi(page, status, signal) {
  const query = new URLSearchParams({ page, status });
  const data = await request(`/api/notifications?${query}`, { signal });
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  return data;
}

export async function getNotificationApi(id, signal) {
  return request(`/api/notifications/${encodeURIComponent(id)}`, { signal });
}

export async function markNotificationReadApi(id, signal) {
  const data = await request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', signal });
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  return data;
}

export function getUnreadNotificationCountApi(signal) {
  return request('/api/notifications/unread-count', { signal });
}

export async function markAllNotificationsReadApi(signal) {
  const data = await request('/api/notifications/read-all', { method: 'PATCH', signal });
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  return data;
}

export async function markNotificationUnreadApi(id, signal) {
  const data = await request(`/api/notifications/${encodeURIComponent(id)}/unread`, { method: 'PATCH', signal });
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  return data;
}
