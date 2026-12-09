import { useEffect, useState } from 'react';
import { getRoomTimetables } from '../api/freeRoomsApi.js';
import { cairoDateTime } from '../utils/roomAvailability.js';

export function useFreeRooms(initialDate) {
  const [date, setDate] = useState(() => initialDate || cairoDateTime().date);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    async function load() {
      try {
        const data = await getRoomTimetables(date, controller.signal);
        if (!controller.signal.aborted) {
          setResponse({ date, revision, data, lastData: data });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse((prev) => ({ date, revision, error: error.message, lastData: prev?.lastData ?? null }));
        }
      }
    }
    load();
    return () => controller.abort();
  }, [date, revision]);

  const current = response?.date === date && response.revision === revision ? response : null;
  const refresh = () => setRevision((value) => value + 1);
  const resetToToday = () => {
    const today = cairoDateTime().date;
    setDate(today);
    setRevision((value) => value + 1);
    return today;
  };
  return {
    date,
    setDate,
    resetToToday,
    data: current?.data,
    shown: current?.data ?? (!current?.error ? (response?.lastData ?? null) : null),
    error: current?.error,
    loading: Boolean(date && !current),
    refresh,
  };
}
