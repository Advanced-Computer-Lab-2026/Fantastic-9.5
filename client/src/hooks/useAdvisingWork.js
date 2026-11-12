import { useEffect, useState } from 'react';
import { advisingWorkApi } from '../api/studentsApi.js';

export function useAdvisingWork(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    advisingWorkApi(path, 'GET', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [path, version]);
  function refresh() { setData(null); setError(''); setVersion(v => v + 1); }
  async function act(endpoint, method, body, message) {
    setBusy(true); setError(''); setNotice('');
    try {
      await advisingWorkApi(endpoint, method, body);
      setNotice(message); refresh(); return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  return { data, error, notice, busy, act, refresh };
}
