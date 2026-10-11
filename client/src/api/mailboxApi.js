// Dev mailbox endpoints. They use their own cookie (not the app session), so the
// mailbox can be opened without logging in to the scheduling system.
async function request(endpoint, { method = 'GET', body, signal } = {}) {
  const response = await fetch(endpoint, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  let json;
  try { json = await response.json(); }
  catch { throw new Error(`Server returned an invalid response (HTTP ${response.status}).`); }
  if (!response.ok || json.ok === false) {
    const error = new Error(json?.error?.message || `Request failed with status ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return json.data;
}

export const getMailboxAccessApi = (email) => request(`/api/dev-mailbox/access?email=${encodeURIComponent(email)}`);
export const unlockMailboxApi = ({ email, answer }) =>
  request('/api/dev-mailbox/login', { method: 'POST', body: { email, answer } });
export const lockMailboxApi = () => request('/api/dev-mailbox/logout', { method: 'POST' });
export const getMailboxApi = (signal) => request('/api/dev-mailbox', { signal });
export const openOwnMailboxApi = () => request('/api/dev-mailbox/open', { method: 'POST' });
