import { useCallback, useEffect, useEffectEvent, useState } from 'react';

// Loads office-hours data with `load(signal)` whenever `key` changes or `reload()` is called (#98); pass
// `load = null` to load nothing. `key` names what is loaded (e.g. advisor and day), so `load` itself may be
// a new function on every render. `loadedAt` is when the data arrived: pages use it as "now" to tell past
// slots from upcoming ones. The last data for the same key stays while a refresh runs, so the line does not jump.
export function useOfficeHoursData(load, key = '') {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const enabled = Boolean(load);
  const fetchData = useEffectEvent((signal) => load(signal));

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetchData(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ version, key, data, loadedAt: Date.now() }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ version, key, error: error.message }); });
    return () => controller.abort();
  }, [enabled, key, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const sameKey = enabled && result?.key === key;
  const current = sameKey && result.version === version;
  return {
    data: sameKey ? result.data ?? null : null,
    loadedAt: sameKey ? result.loadedAt ?? 0 : 0,
    error: current ? result.error ?? '' : '',
    loading: enabled && !current,
    reload,
  };
}
