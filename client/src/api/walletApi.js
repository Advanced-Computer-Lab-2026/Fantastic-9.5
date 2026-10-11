export async function getMyWalletApi(cursor, signal) {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : '';
  const response = await fetch(`/api/wallet/me${query}`, { credentials: 'include', signal });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not load your wallet. Please try again.');
  return json.data;
}
