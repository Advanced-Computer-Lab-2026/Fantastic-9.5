import { useCallback, useEffect, useState } from 'react';
import { getMyExitExamsApi } from '../api/exitExamsApi.js';

// The Advisor's own exit-exam requests with their status and the Coordinator's response.
export function useMyExitExams() {
  const [state, setState] = useState({ requests: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyExitExamsApi(controller.signal)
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
