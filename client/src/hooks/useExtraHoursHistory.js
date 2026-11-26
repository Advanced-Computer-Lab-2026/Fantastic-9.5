import { useEffect, useState } from 'react';
import { getMyExtraHoursHistoryApi } from '../api/extraHoursApi.js';

export function useExtraHoursHistory(recordRevision) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getMyExtraHoursHistoryApi(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ revision, data, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ revision, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [revision, recordRevision]);

  const current = result?.revision === revision ? result : null;
  return { data: current?.data, error: current?.error, loading: !current,
    reload: () => setRevision((value) => value + 1) };
}
