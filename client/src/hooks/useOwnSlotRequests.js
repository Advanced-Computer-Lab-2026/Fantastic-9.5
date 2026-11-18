import { useEffect, useRef, useState } from 'react';
import { listOwnSlotRequestsApi, withdrawOwnSlotRequestApi } from '../api/slotChangeRequestsApi.js';

export function useOwnSlotRequests() {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const action = useRef(null);
  const key = page + ':' + version;
  useEffect(() => {
    const controller = new AbortController();
    listOwnSlotRequestsApi(page, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, data });
    }).catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [page, key]);
  useEffect(() => () => action.current?.abort(), []);
  const reload = () => setVersion(v => v + 1);
  async function withdraw(id) {
    if (action.current) return;
    const controller = new AbortController(); action.current = controller;
    setPending(id); setActionError(''); setNotice('');
    try {
      await withdrawOwnSlotRequestApi(id, controller.signal);
      if (!controller.signal.aborted) setNotice('Request withdrawn. Your assigned schedule has not changed.');
    } catch (error) { if (!controller.signal.aborted) setActionError(error.message); }
    finally {
      if (!controller.signal.aborted) { setPending(''); reload(); }
      if (action.current === controller) action.current = null;
    }
  }
  const current = result?.key === key;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    pending, notice, actionError, setPage, reload, withdraw };
}
