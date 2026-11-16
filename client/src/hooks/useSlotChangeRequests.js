import { useCallback, useEffect, useState } from 'react';
import { listSlotChangeRequestsApi } from '../api/slotChangeRequestsApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

export const EMPTY_SLOT_REQUEST_FILTERS = { status: '', advisor: '', course: '', from: '', to: '' };

// #43/#44/#45: one page of slot-change requests for the search and active filters. Changing either
// returns to page 1. `search` is what is typed; the server is asked once typing pauses.
export function useSlotChangeRequests() {
  const [page, setPage] = useState(1);
  const [filters, setFiltersState] = useState(EMPTY_SLOT_REQUEST_FILTERS);
  const [search, setSearchState] = useState('');
  const query = useDebouncedValue(search.trim());
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  // The advisors and courses offered in the filters do not depend on the filters, so keep them while a page reloads.
  const [options, setOptions] = useState(null);
  const key = `${page}|${reloadKey}|${query}|${JSON.stringify(filters)}`;

  useEffect(() => {
    const controller = new AbortController();
    listSlotChangeRequestsApi({ page, filters: { ...filters, search: query } }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) { setResult({ key, data, error: '' }); setOptions(data.options); } })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, page, filters, query]);

  const setFilters = useCallback((next) => { setPage(1); setFiltersState(next); }, []);
  const setSearch = useCallback((next) => { setPage(1); setSearchState(next); }, []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    options, page, setPage, filters, setFilters, search, query, setSearch, reload,
  };
}
