import { useEffect, useState } from 'react';
import { getSwapOptionsApi } from '../api/schedulesApi.js';

// #34: eligible whole-schedule swap groups for the signed-in normal student.
export function useSwapOptions() {
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSwapOptionsApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  function refresh() {
    setSelectedId(''); setLoading(true); setError(''); setRefreshKey((key) => key + 1);
  }
  const groups = (data?.groups ?? []).map((group) => ({ ...group, _id: group.templateId }));
  return { data, groups, selected: groups.find((group) => group._id === selectedId), loading, error, refresh, select: setSelectedId };
}
