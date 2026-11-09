import { useEffect, useState } from 'react';
import { getPendingWorkApi } from '../api/pendingWorkApi.js';

// #122: dashboard data for one grouping. Changing the grouping or reloading resets to loading.
export function usePendingWork(groupBy) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${groupBy}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getPendingWorkApi({ groupBy }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, groupBy]);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    reload: () => setReloadKey((value) => value + 1),
  };
}
