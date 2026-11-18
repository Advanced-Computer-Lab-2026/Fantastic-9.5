import { useEffect, useState } from 'react';
import { listExtraHoursRequestsApi } from '../api/extraHoursApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

export function useExtraHoursRequestSearch() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const query = useDebouncedValue(search.trim());
  const typing = search.trim() !== query;
  const key = JSON.stringify([query, page, revision]);

  useEffect(() => {
    if (typing) return;
    const controller = new AbortController();
    listExtraHoursRequestsApi({ search: query, page }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [key, page, query, typing]);

  const current = !typing && result?.key === key ? result : null;
  return {
    search, query, data: current?.data, error: current?.error, loading: !current,
    changeSearch: (value) => { setPage(1); setSearch(value); },
    setPage,
    reload: () => setRevision((value) => value + 1),
  };
}
