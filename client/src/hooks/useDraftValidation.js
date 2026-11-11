import { useCallback, useEffect, useState } from 'react';
import { getDraftValidationApi } from '../api/advisingScheduleApi.js';

// #79 Validation issues of an advising draft. Re-checks after every saved edit (new version)
// and when the user asks to check again.
export function useDraftValidation(studentId, version) {
  const [recheck, setRecheck] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: null, error: '' });
  const key = `${studentId}:${version}:${recheck}`;

  useEffect(() => {
    const controller = new AbortController();
    getDraftValidationApi(studentId, controller.signal)
      .then((data) => setLoaded({ key, data, error: '' }))
      .catch((failure) => { if (!controller.signal.aborted) setLoaded({ key, data: null, error: failure.message }); });
    return () => controller.abort();
  }, [studentId, key]);

  const refresh = useCallback(() => setRecheck((value) => value + 1), []);
  const loading = loaded.key !== key;
  return { data: loaded.data, loading, error: loading ? '' : loaded.error, refresh };
}
