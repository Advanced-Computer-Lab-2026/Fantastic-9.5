import { useEffect, useState } from 'react';
import { getRoomTimetables } from '../api/freeRoomsApi.js';

export function useFreeRooms(date) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    async function load() {
      try {
        const data = await getRoomTimetables(date, controller.signal);
        if (!controller.signal.aborted) setResponse({ date, revision, data });
      } catch (error) {
        if (!controller.signal.aborted) setResponse({ date, revision, error: error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [date, revision]);
  const current = response?.date === date && response.revision === revision ? response : null;
  return { data: current?.data, error: current?.error, loading: Boolean(date && !current),
    refresh: () => setRevision(value => value + 1) };
}
