import { useEffect, useState } from 'react';
import { listExtraHoursRequestsApi } from '../api/extraHoursApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

export const EMPTY_EXTRA_HOURS_FILTERS = { advisor: '', decision: '', settlementOption: '', settlementStatus: '' };

export function useExtraHoursRequestSearch() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(EMPTY_EXTRA_HOURS_FILTERS);
  const [advisors, setAdvisors] = useState([]);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const query = useDebouncedValue(search.trim());
  const typing = search.trim() !== query;
  const key = JSON.stringify([query, filters, page, revision]);

  useEffect(() => {
    if (typing) return;
    const controller = new AbortController();
    listExtraHoursRequestsApi({ search: query, page, filters }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult({ key, data, error: '' });
        setAdvisors(data.options.advisors);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [key, page, query, filters, typing]);

  const current = !typing && result?.key === key ? result : null;
  return {
    search, filters, advisors, data: current?.data, error: current?.error, loading: !current,
    changeSearch: (value) => { setPage(1); setSearch(value); },
    changeFilters: (value) => { setPage(1); setFilters(value); },
    setPage,
    reload: () => setRevision((value) => value + 1),
  };
}
