import { useCallback, useEffect, useState } from 'react';
import { decidePlanApi, getPlanAdvisorsApi, getSubmittedPlansApi } from '../api/graduationPlansApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

export const EMPTY_PLAN_FILTERS = { q: '', status: '', advisor: '', submittedFrom: '', submittedTo: '' };

// #110: submitted graduation plans and their statuses, narrowed on the server by #111 filters and #112 search
// (the search text is debounced); #113: the Coordinator's decision on one of them. Coordinators also get the
// Advisors who submitted plans, for the Advisor filter.
export function useSubmittedPlans(filters, isCoordinator) {
  // The latest response with the request it answers; loading = it does not answer the current request yet.
  const [result, setResult] = useState(null);
  const [advisors, setAdvisors] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const q = useDebouncedValue(filters.q);
  const { status, advisor, submittedFrom, submittedTo } = filters;

  const text = q.trim();
  const requestKey = JSON.stringify([text, status, advisor, submittedFrom, submittedTo, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    getSubmittedPlansApi({ q: text, status, advisor, submittedFrom, submittedTo }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ requestKey, plans: data.plans ?? [], error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ requestKey, plans: [], error: error.message }); });
    return () => controller.abort();
  }, [requestKey, text, status, advisor, submittedFrom, submittedTo]);

  useEffect(() => {
    if (!isCoordinator) return undefined;
    const controller = new AbortController();
    getPlanAdvisorsApi(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setAdvisors(data.advisors ?? []); })
      .catch(() => { if (!controller.signal.aborted) setAdvisors([]); }); // the filter just stays empty
    return () => controller.abort();
  }, [isCoordinator, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const decide = async (plan, decision, responseNote) => {
    await decidePlanApi(plan.id, { decision, responseNote, expectedVersion: plan.version });
    reload();
  };
  const current = result?.requestKey === requestKey;
  return { plans: current ? result.plans : [], error: current ? result.error : '', loading: !current, advisors, reload, decide };
}
