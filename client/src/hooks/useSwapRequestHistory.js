import { useEffect, useState } from 'react';
import { getSwapRequestHistoryApi } from '../api/schedulesApi.js';

// #38: the signed-in normal student's own whole-schedule swap requests with their
// group details and statuses. Read-only: this list performs no action, so it has
// no form error and no success message.
export function useSwapRequestHistory() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSwapRequestHistoryApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  function refresh() {
    setError(''); setLoading(true); setRefreshKey((key) => key + 1);
  }

  return { requests: data?.requests ?? [], message: data?.message ?? '', loading, error, refresh };
}
