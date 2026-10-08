import { useEffect, useRef, useState } from 'react';
import { getEligibleAdvisorsApi } from '../api/advisorsApi.js';
import { assignAdvisorApi } from '../api/studentsApi.js';

export function useAdvisorAssignment(student, onAssigned) {
  const [advisors, setAdvisors] = useState([]);
  const [advisorId, setAdvisorId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [requestKey, setRequestKey] = useState(0);
  const mutation = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getEligibleAdvisorsApi(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setAdvisors(result.advisors); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [requestKey]);
  useEffect(() => () => mutation.current?.abort(), []);

  function refresh() {
    if (mutation.current) return;
    setLoading(true); setError(''); setAdvisorId(''); setAdvisors([]);
    setRequestKey((key) => key + 1);
  }

  async function assign() {
    if (!advisorId || advisorId === student.assignedAdvisor?.id || loading || stale || mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setSaving(true); setError('');
    try {
      const result = await assignAdvisorApi(student.userId, advisorId, student.assignedAdvisor?.id ?? null, controller.signal);
      if (!controller.signal.aborted) onAssigned(result);
    } catch (failure) {
      if (!controller.signal.aborted) { setError(failure.message); setStale(failure.status === 409); }
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return { advisors, advisorId, loading, saving, error, stale, refresh, assign,
    selectAdvisor: (value) => { if (!mutation.current) setAdvisorId(value); } };
}
