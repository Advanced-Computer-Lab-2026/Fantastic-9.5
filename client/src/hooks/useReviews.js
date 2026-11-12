import { useCallback, useEffect, useState } from 'react';
import { decideExitExamApi, getPendingExitExamsApi } from '../api/exitExamsApi.js';
import { decidePlanApi, getPendingPlansApi } from '../api/graduationPlansApi.js';

// #109 / #113: the Coordinator's pending exit-exam requests and graduation plans.
export function useReviews() {
  const [state, setState] = useState({ exams: [], plans: [], loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getPendingExitExamsApi(controller.signal), getPendingPlansApi(controller.signal)])
      .then(([exams, plans]) => {
        if (!controller.signal.aborted) setState({ exams: exams.requests ?? [], plans: plans.plans ?? [], loading: false, error: '' });
      })
      .catch((error) => { if (!controller.signal.aborted) setState({ exams: [], plans: [], loading: false, error: error.message }); });
    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const decideExam = async (item, decision, responseNote) => {
    await decideExitExamApi(item.id, { decision, responseNote, expectedVersion: item.version });
    reload();
  };
  const decidePlan = async (item, decision, responseNote) => {
    await decidePlanApi(item.id, { decision, responseNote, expectedVersion: item.version });
    reload();
  };
  return { ...state, reload, decideExam, decidePlan };
}
