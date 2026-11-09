import { useCallback, useEffect, useState } from 'react';
import { getScheduleActivityApi } from '../api/scheduleActivityApi.js';

// #123: one page of schedule activity; `studentId` limits it to one student. Changing either resets loading.
export function useScheduleActivity(studentId = '') {
  const [page, setPage] = useState(1);
  const [filters, setFiltersState] = useState({ action: '', from: '', to: '', search: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${studentId}|${page}|${reloadKey}|${JSON.stringify(filters)}`;

  useEffect(() => {
    const controller = new AbortController();
    getScheduleActivityApi({ studentId, page, filters }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, studentId, page, filters]);

  // Accepts a filters object or an updater function; any change returns to the first page.
  const setFilters = useCallback((next) => { setPage(1); setFiltersState(next); }, []);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    page,
    setPage,
    filters,
    setFilters,
    reload: () => setReloadKey((value) => value + 1),
  };
}
