import { useCallback, useEffect, useState } from 'react';
import { decidePlanApi, getSubmittedPlansApi } from '../api/graduationPlansApi.js';

// #110: submitted graduation plans and their statuses; #113: the Coordinator's decision on one of them.
export function useSubmittedPlans(filters = {}, enabled = true) {
  const [state, setState] = useState({ plans: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const { search, status, advisor, fromDate, toDate } = filters;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    getSubmittedPlansApi({ search, status, advisor, fromDate, toDate }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ plans: data.plans ?? [], loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ plans: [], loading: false, error: error.message }); });
    return () => controller.abort();
  }, [enabled, reloadKey, search, status, advisor, fromDate, toDate]);

  const reload = useCallback(() => {
    if (!enabled) return;
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, [enabled]);
  const decide = async (plan, decision, responseNote) => {
    await decidePlanApi(plan.id, { decision, responseNote, expectedVersion: plan.version });
    reload();
  };
  return { ...state, reload, decide };
}
