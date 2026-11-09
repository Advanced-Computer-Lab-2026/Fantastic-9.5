// #122: the Coordinator's pending-work dashboard, grouped by studentType, requestType or advisor.
export async function getPendingWorkApi({ groupBy }, signal) {
  const response = await fetch(`/api/pending-work?groupBy=${encodeURIComponent(groupBy)}`, {
    credentials: 'include', signal, cache: 'no-store',
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load the pending-work dashboard.');
  return json.data;
}
