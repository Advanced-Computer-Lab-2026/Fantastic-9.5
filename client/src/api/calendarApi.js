async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || `Request failed with status ${response.status}.`);
  return json.data;
}

// #116: connection status, and pushing the processed schedule to the student's calendar.
export const getCalendarStatusApi = (signal) => request('/api/calendar/status', { signal, cache: 'no-store' });
export const syncCalendarApi = () => request('/api/calendar/sync', { method: 'POST' });
export const GOOGLE_CALENDAR_CONNECT_URL = '/api/calendar/oauth/google';
export const unsyncCalendarApi = () => request('/api/calendar/events', { method: 'DELETE' });
export const disconnectCalendarApi = () => request('/api/calendar/connection', { method: 'DELETE' });
