import { useCallback, useEffect, useState } from 'react';
import { getSlotChangeRequestApi } from '../api/slotChangeRequestsApi.js';

// #46: the details of the selected slot-change request.
export function useSlotChangeRequestDetails(requestId) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${requestId}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getSlotChangeRequestApi(requestId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, requestId]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const current = result?.key === key;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current, reload };
}
