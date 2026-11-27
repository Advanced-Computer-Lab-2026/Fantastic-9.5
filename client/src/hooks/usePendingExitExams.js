import { useCallback, useEffect, useState } from 'react';
import { decideExitExamApi, getPendingExitExamsApi } from '../api/exitExamsApi.js';

// #109: the Coordinator's pending exit-exam requests and decision.
export function usePendingExitExams() {
  const [state, setState] = useState({ requests: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPendingExitExamsApi(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ requests: data.requests ?? [], loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ requests: [], loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, []);
  const decide = async (request, decision, responseNote) => {
    await decideExitExamApi(request.id, { decision, responseNote, expectedVersion: request.version });
    reload();
  };
  return { ...state, reload, decide };
}
