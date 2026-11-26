import { useEffect, useRef, useState } from 'react';
import { advisingWorkApi } from '../api/studentsApi.js';

export function useAdvisingWork(path) {
  const [result, setResult] = useState(null);
  const [action, setAction] = useState(null);
  const pending = useRef(null);
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([path, version]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    advisingWorkApi(path, 'GET', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setResult({ key, data: value });
    }).catch(e => { if (!controller.signal.aborted) setResult({ key, error: e.message }); });
    return () => controller.abort();
  }, [path, key]);
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, [path]);
  function refresh() {
    setAction(current => current?.path === path ? { ...current, error: '' } : current);
    setVersion(v => v + 1);
  }
  async function act(endpoint, method, body, message) {
    if (pending.current) return false;
    const controller = new AbortController();
    pending.current = controller;
    setAction({ path, busy: true });
    try {
      await advisingWorkApi(endpoint, method, body, controller.signal);
      if (controller.signal.aborted) return false;
      setAction({ path, notice: message });
      setVersion(v => v + 1);
      return true;
    } catch (e) {
      if (!controller.signal.aborted) setAction({ path, error: e.message });
      return false;
    } finally { if (pending.current === controller) pending.current = null; }
  }
  const current = result?.key === key ? result : null;
  const currentAction = action?.path === path ? action : null;
  return { data: current?.data ?? null, error: currentAction?.error || current?.error || '',
    notice: currentAction?.notice || '', busy: Boolean(currentAction?.busy), act, refresh };
}
