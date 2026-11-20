import { useCallback, useEffect, useState } from 'react';

export function useRequestDetails(requestId, getRequest) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${requestId}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getRequest(requestId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, requestId, getRequest]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const current = result?.key === key;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current, reload };
}
