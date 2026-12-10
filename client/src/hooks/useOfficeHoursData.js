import { useCallback, useEffect, useState } from 'react';

// Loads office-hours data with `load(signal)` whenever `key` changes or `reload()` is called (#98).
// `loadedAt` is when the data arrived: pages use it as "now" to tell past slots from upcoming ones.
// The last data stays while a refresh runs, so the line does not jump.
export function useOfficeHoursData(load, key = '') {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!load) return undefined;
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ version, key, data, loadedAt: Date.now() }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ version, key, error: error.message }); });
    return () => controller.abort();
  }, [load, key, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = Boolean(load) && result?.version === version && result?.key === key;
  const sameKey = result?.key === key;
  return {
    data: sameKey ? result?.data ?? null : null,
    loadedAt: result?.loadedAt ?? 0,
    error: current ? result.error ?? '' : '',
    loading: Boolean(load) && !current,
    reload,
  };
}
