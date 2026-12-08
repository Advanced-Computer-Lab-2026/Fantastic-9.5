import { useCallback, useEffect, useState } from 'react';
import { getSeatGroupApi, listSeatOfferingsApi } from '../api/seatManagementApi.js';

// Loads `load(signal)` whenever `key` or the reload counter changes; null key means nothing to load.
export function useLoad(key, load) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const token = key === null ? null : `${key}:${version}`;
  useEffect(() => {
    if (token === null) return undefined;
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ token, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ token, error: error.message }); });
    return () => controller.abort();
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps -- `load` is keyed by `key`
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = token !== null && result?.token === token;
  return { data: current ? result.data : null, error: current ? result.error ?? '' : '', loading: token !== null && !current, reload };
}

// Coordinator graduation-priority seating: every group of the term and the open group's details.
export function useSeatManagement(selected) {
  const offerings = useLoad('offerings', listSeatOfferingsApi);
  const groupKey = selected ? `${selected.offeringId}:${selected.slotId}` : null;
  const group = useLoad(groupKey, (signal) => getSeatGroupApi(selected.offeringId, selected.slotId, signal));
  return { offerings, group };
}
