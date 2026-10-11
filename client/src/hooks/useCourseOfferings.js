import { useCallback, useEffect, useMemo, useState } from 'react';
import { listOfferingsApi } from '../api/courseOfferingsApi.js';

// Offerings for the active filters; `enabled` lets the page skip loading while on the filter form.
export function useCourseOfferings(filters, enabled) {
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', offerings: [], error: '' });
  const key = JSON.stringify({ filters, reloadKey });
  const loading = enabled && loaded.key !== key;

  useEffect(() => {
    if (!enabled) return undefined;
    let current = true;
    const params = Object.fromEntries(Object.entries(JSON.parse(key).filters).filter(([, value]) => value));
    listOfferingsApi(params)
      .then((offerings) => current && setLoaded({ key, offerings, error: '' }))
      .catch((error) => current && setLoaded({ key, offerings: [], error: error.message }));
    return () => { current = false; };
  }, [enabled, key]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const offerings = useMemo(() => loaded.offerings, [loaded.offerings]);
  return { offerings, loading, error: loading ? '' : loaded.error, reload };
}
