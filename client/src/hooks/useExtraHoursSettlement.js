import { useEffect, useRef, useState } from 'react';
import { getMyExtraHoursApi, confirmSettlementChoiceApi } from '../api/extraHoursApi.js';

export function useExtraHoursSettlement() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const pending = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getMyExtraHoursApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, [refreshKey]);

  function reload() {
    if (pending.current) return;
    setLoading(true); setError(''); setSaveError(''); setNotice('');
    setRefreshKey((key) => key + 1);
  }

  function clearFeedback() { setSaveError(''); setNotice(''); }

  async function confirm(request, option) {
    if (pending.current || loading || !request.canChoose) return;
    const controller = new AbortController(); pending.current = controller;
    setSaving(true); setSaveError(''); setNotice('');
    try {
      const result = await confirmSettlementChoiceApi(request._id, option, request.version, controller.signal);
      if (controller.signal.aborted) return;
      setData((current) => ({ ...current, requests: current.requests.map((item) => item._id === request._id ? result.request : item) }));
      setNotice(option === 'payNow'
        ? 'Pay now selected. Payment is still required before the extra hours become active.'
        : 'Next university installment selected. Installment confirmation is still required before the extra hours become active.');
    } catch (reason) { if (!controller.signal.aborted) setSaveError(reason.message); }
    finally { if (!controller.signal.aborted) { pending.current = null; setSaving(false); } }
  }
  return { data, loading, error, saving, saveError, notice, reload, confirm, clearFeedback };
}
