import { useEffect, useState } from 'react';
import { getScheduleActivityApi } from '../api/scheduleActivityApi.js';

// #123: one page of schedule activity; `studentId` limits it to one student. Changing either resets loading.
export function useScheduleActivity(studentId = '') {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${studentId}|${page}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getScheduleActivityApi({ studentId, page }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, studentId, page]);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    page,
    setPage,
    reload: () => setReloadKey((value) => value + 1),
  };
}
