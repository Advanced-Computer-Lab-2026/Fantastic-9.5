import { useEffect, useRef, useState } from 'react';
import { confirmExtraHoursInstallmentApi, getExtraHoursInstallmentApi } from '../api/extraHoursApi.js';

export function useExtraHoursInstallment(id) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const pending = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getExtraHoursInstallmentApi(id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setDetails(result); })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, [id, refreshKey]);

  function reload() {
    if (pending.current) return;
    setError(''); setLoading(true); setDetails(null); setRefreshKey((key) => key + 1);
  }

  async function submit() {
    if (pending.current || loading || !details?.canReview || !details.installment) return;
    const controller = new AbortController(); pending.current = controller;
    setSaving(true); setError('');
    try {
      const result = await confirmExtraHoursInstallmentApi(id, details.version, details.installment.dueDate, controller.signal);
      if (!controller.signal.aborted) setDetails(result);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason.message);
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setSaving(false); }
    }
  }

  return { details, loading, saving, error, reload, submit };
}
