import { useCallback, useEffect, useState } from 'react';
import { decidePlanApi, getSubmittedPlansApi } from '../api/graduationPlansApi.js';

// #110: submitted graduation plans and their statuses; #113: the Coordinator's decision on one of them.
export function useSubmittedPlans(filters = {}) {
  const [state, setState] = useState({ plans: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSubmittedPlansApi(filters, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ plans: data.plans ?? [], loading: false, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ plans: [], loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey, filters.search, filters.status, filters.advisor, filters.fromDate, filters.toDate]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, []);
  const decide = async (plan, decision, responseNote) => {
    await decidePlanApi(plan.id, { decision, responseNote, expectedVersion: plan.version });
    reload();
  };
  return { ...state, reload, decide };
}
