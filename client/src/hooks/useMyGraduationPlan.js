import { useCallback, useEffect, useState } from 'react';
import { getMyGraduationPlanApi } from '../api/graduationPlansApi.js';

// #114: the advising student's accepted graduation plan (`plan` is null until one is accepted).
export function useMyGraduationPlan() {
  const [state, setState] = useState({ plan: null, loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyGraduationPlanApi(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ plan: data.plan ?? null, loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ plan: null, loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, []);
  return { ...state, reload };
}
