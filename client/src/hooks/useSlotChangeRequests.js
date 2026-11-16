import { useCallback, useEffect, useState } from 'react';
import { listSlotChangeRequestsApi } from '../api/slotChangeRequestsApi.js';

export const EMPTY_SLOT_REQUEST_FILTERS = { status: '', advisor: '', course: '', from: '', to: '' };

// #43/#45: one page of slot-change requests for the active filters. Changing a filter returns to page 1.
export function useSlotChangeRequests() {
  const [page, setPage] = useState(1);
  const [filters, setFiltersState] = useState(EMPTY_SLOT_REQUEST_FILTERS);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  // The advisors and courses offered in the filters do not depend on the filters, so keep them while a page reloads.
  const [options, setOptions] = useState(null);
  const key = `${page}|${reloadKey}|${JSON.stringify(filters)}`;

  useEffect(() => {
    const controller = new AbortController();
    listSlotChangeRequestsApi({ page, filters }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) { setResult({ key, data, error: '' }); setOptions(data.options); } })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, page, filters]);

  const setFilters = useCallback((next) => { setPage(1); setFiltersState(next); }, []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    options, page, setPage, filters, setFilters, reload,
  };
}
