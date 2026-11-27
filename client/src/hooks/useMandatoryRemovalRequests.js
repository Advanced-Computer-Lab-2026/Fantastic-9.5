import { useCallback, useEffect, useState } from 'react';
import { listRemovalRequestsApi } from '../api/mandatoryRemovalsApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

export const EMPTY_REMOVAL_REQUEST_FILTERS = { status: '', advisor: '', from: '', to: '' };

export function useMandatoryRemovalRequests() {
  const [page, setPage] = useState(1);
  const [filters, setFiltersState] = useState(EMPTY_REMOVAL_REQUEST_FILTERS);
  const [search, setSearchState] = useState('');
  const query = useDebouncedValue(search.trim());
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const [options, setOptions] = useState(null);
  const key = JSON.stringify([page, reloadKey, query, filters]);

  useEffect(() => {
    const controller = new AbortController();
    listRemovalRequestsApi({ page, filters: { ...filters, search: query } }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult({ key, data, error: '' });
        setOptions(data.options);
      })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, page, filters, query]);

  const setFilters = useCallback((next) => { setPage(1); setFiltersState(next); }, []);
  const setSearch = useCallback((next) => { setPage(1); setSearchState(next); }, []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const current = result?.key === key && search.trim() === query;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    options, page, setPage, filters, setFilters, search, query, setSearch, reload };
}
