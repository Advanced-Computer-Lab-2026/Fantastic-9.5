import { useEffect, useState } from 'react';
import { getPendingWorkApi } from '../api/pendingWorkApi.js';

// #122: dashboard data for one grouping. Changing the grouping or reloading resets to loading.
// `shown` is the latest successful response, kept while the next grouping loads: the term, totals and
// workflow statuses are the same for every grouping, so the filters above the queue do not flicker.
export function usePendingWork(groupBy) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const [latest, setLatest] = useState(null);
  const key = `${groupBy}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getPendingWorkApi({ groupBy }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) { setResult({ key, data, error: '' }); setLatest(data); } })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, groupBy]);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    shown: current ? result.data : latest,
    error: current ? result.error : '',
    loading: !current,
    reload: () => setReloadKey((value) => value + 1),
  };
}
