import { useEffect, useRef, useState } from 'react';
import { cancelExtraHoursCheckoutApi, checkExtraHoursPaymentApi, getExtraHoursPaymentApi,
  retryExtraHoursPaymentApi, startExtraHoursPaymentApi } from '../api/extraHoursApi.js';

export function useExtraHoursPayment(id, onRecordChange, recordId) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const pending = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getExtraHoursPaymentApi(id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setDetails(result); })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, [id, refreshKey]);

  function reload() {
    if (pending.current) return;
    setError(''); setLoading(true); setRefreshKey((key) => key + 1);
  }

  async function act(action) {
    if (pending.current || loading || !details || (recordId && details.payment?.id !== recordId)) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError('');
    try {
      const result = await action(details, controller.signal);
      if (controller.signal.aborted) return;
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setDetails((current) => ({ ...current, activationIssue: undefined, ...result }));
      onRecordChange?.();
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(reason.message);
        // A checkout can have been created even if its network response was lost.
        try {
          const current = await getExtraHoursPaymentApi(id, controller.signal);
          if (!controller.signal.aborted) { setDetails(current); onRecordChange?.(); }
        } catch { /* Keep the original error and the reload action. */ }
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false); }
    }
  }

  const submit = (method) => act((current, signal) => method
    ? startExtraHoursPaymentApi(id, method, current.version, signal, recordId)
    : checkExtraHoursPaymentApi(id, signal, recordId));
  const retry = () => act((current, signal) => retryExtraHoursPaymentApi(id, current.version, current.payment.attempt, signal));
  const cancel = () => act((current, signal) => cancelExtraHoursCheckoutApi(id, current.payment.attempt, signal));
  return { details, loading, busy, error, reload, submit, retry, cancel };
}
