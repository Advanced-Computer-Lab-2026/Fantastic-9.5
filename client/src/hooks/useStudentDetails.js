import { useEffect, useState } from 'react';
import { getStudentDetailsApi } from '../api/studentsApi.js';

// Details of the student whose id is in the address (#students/<userId>); '' means none is open.
export function useStudentDetails(selectedUserId) {
  const [loadedFor, setLoadedFor] = useState(selectedUserId);
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(Boolean(selectedUserId));
  const [error, setError] = useState('');
  const [requestKey, setRequestKey] = useState(0);

  // A different student was opened (or the details closed): start again for them.
  if (loadedFor !== selectedUserId) {
    setLoadedFor(selectedUserId);
    setStudent(null);
    setError('');
    setLoading(Boolean(selectedUserId));
  }

  useEffect(() => {
    if (!selectedUserId) return;
    const controller = new AbortController();
    getStudentDetailsApi(selectedUserId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setStudent(result); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedUserId, requestKey]);

  function refresh({ background = false } = {}) {
    if (!background) setLoading(true);
    setError(''); setRequestKey((key) => key + 1);
  }

  return { student, loading, error, refresh, setStudent };
}
