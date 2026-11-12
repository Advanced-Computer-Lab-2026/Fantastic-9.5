import { useCallback, useEffect, useState } from 'react';
import { getExitExamsForMeApi } from '../api/exitExamsApi.js';

// #115: the exit-exam requests submitted for the advising student, with status and the Coordinator's response.
export function useExitExamsForMe() {
  const [state, setState] = useState({ requests: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getExitExamsForMeApi(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ requests: data.requests ?? [], loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ requests: [], loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, []);
  return { ...state, reload };
}
