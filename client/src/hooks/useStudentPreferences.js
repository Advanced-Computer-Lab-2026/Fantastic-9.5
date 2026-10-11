import { useEffect, useState } from 'react';
import { getStudentPreferencesApi } from '../api/studentPreferencesApi.js';

export function useStudentPreferences(studentId) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getStudentPreferencesApi(studentId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ studentId, revision, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ studentId, revision, error: error.message }); });
    return () => controller.abort();
  }, [studentId, revision]);
  const current = result?.studentId === studentId && result.revision === revision;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    refresh: () => setRevision((value) => value + 1) };
}
