import { useEffect, useState } from 'react';
import { getSwapCandidatesApi } from '../api/schedulesApi.js';

// #36: open whole-schedule swap requests the signed-in normal student can
// complete — same subjects, same term, requester's desired groups include the
// student's group. The list is anonymous on purpose.
export function useSwapCandidates() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSwapCandidatesApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  function refresh() {
    setExpandedId(''); setError(''); setLoading(true); setRefreshKey((key) => key + 1);
  }

  function toggleExpanded(id) {
    setExpandedId((current) => (current === id ? '' : id));
  }

  return {
    data, requests: data?.requests ?? [], message: data?.message ?? '',
    weekDays: data?.weekDays ?? [],
    loading, error, expandedId, refresh, toggleExpanded,
  };
}
