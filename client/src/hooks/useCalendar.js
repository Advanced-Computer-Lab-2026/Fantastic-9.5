import { useCallback, useEffect, useState } from 'react';
import { disconnectCalendarApi, getCalendarStatusApi, syncCalendarApi, unsyncCalendarApi } from '../api/calendarApi.js';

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

  const unsync = useCallback(async () => {
    setSyncing(true); setMessage('');
    try {
      const result = await unsyncCalendarApi();
      setMessage(`${result.eventsRemoved} class events were removed from your Google Calendar.`);
    } catch (error) { setMessage(error.message); }
    setSyncing(false);
    setReloadKey((value) => value + 1);
  }, []);

  const disconnect = useCallback(async () => {
    setSyncing(true); setMessage('');
    try {
      const result = await disconnectCalendarApi();
      setMessage(result.eventsLeft
        ? `Google Calendar was disconnected, but access had already been lost, so ${result.eventsLeft} class events could not be removed. Delete them in Google Calendar.`
        : `Google Calendar was disconnected${result.eventsRemoved ? ` and ${result.eventsRemoved} class events were removed` : ''}.`);
    }
    catch (error) { setMessage(error.message); }
    setSyncing(false);
    setReloadKey((value) => value + 1);
  }, []);

  return { ...state, syncing, message, sync, unsync, disconnect, reload: () => setReloadKey((value) => value + 1) };
}
