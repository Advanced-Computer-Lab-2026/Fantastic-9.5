import { useCallback, useEffect, useState } from 'react';
import { getCalendarStatusApi, syncCalendarApi } from '../api/calendarApi.js';

export function useCalendar() {
  const [state, setState] = useState({ status: null, loading: true, error: '' });
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getCalendarStatusApi(controller.signal)
      .then((status) => { if (!controller.signal.aborted) setState({ status, loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ status: null, loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey]);

  const sync = useCallback(async () => {
    setSyncing(true); setMessage('');
    try {
      const result = await syncCalendarApi();
      setMessage(`${result.syncedEvents} calendar events are up to date.`);
    } catch (error) { setMessage(error.message); }
    setSyncing(false);
    setReloadKey((value) => value + 1);
  }, []);

  return { ...state, syncing, message, sync, reload: () => setReloadKey((value) => value + 1) };
}
