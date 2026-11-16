import { useCallback, useEffect, useState } from 'react';
import { listRemovalRequestsApi } from '../api/mandatoryRemovalsApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

// #65/#66: one page of mandatory-course removal requests for the search. `search` is what is typed;
// the server is asked once typing pauses. A new search returns to page 1.
export function useMandatoryRemovalRequests() {
  const [page, setPage] = useState(1);
  const [search, setSearchState] = useState('');
  const query = useDebouncedValue(search.trim());
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${page}|${reloadKey}|${query}`;

  useEffect(() => {
    const controller = new AbortController();
    listRemovalRequestsApi({ page, search: query }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, page, query]);

  const setSearch = useCallback((next) => { setPage(1); setSearchState(next); }, []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const current = result?.key === key;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    page, setPage, search, query, setSearch, reload };
}
