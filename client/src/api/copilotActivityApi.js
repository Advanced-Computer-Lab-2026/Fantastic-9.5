// Copilot activity for the current term (Coordinator).
async function request(url, signal) {
  const response = await fetch(url, { credentials: 'include', signal, cache: 'no-store' });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load Copilot activity. Try again.');
  return json.data;
}

export function getCopilotActivityApi({ search, outcome, page }, signal) {
  const params = new URLSearchParams({ page: String(page) });
  if (search) params.set('search', search);
  if (outcome) params.set('outcome', outcome);
  return request(`/api/copilot-activity?${params}`, signal);
}

export const getCopilotActivityRunApi = (runId, signal) => request(`/api/copilot-activity/${encodeURIComponent(runId)}`, signal);
