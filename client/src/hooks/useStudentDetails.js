import { useEffect, useState } from 'react';
import { getStudentDetailsApi } from '../api/studentsApi.js';

export function useStudentDetails() {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requestKey, setRequestKey] = useState(0);

  useEffect(() => {
    if (!selectedUserId) return;
    const controller = new AbortController();
    getStudentDetailsApi(selectedUserId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setStudent(result); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedUserId, requestKey]);

  function open(userId) {
    setSelectedUserId(userId); setStudent(null); setLoading(true); setError('');
  }
  function close() { setSelectedUserId(''); setStudent(null); setError(''); }
  function refresh({ background = false } = {}) {
    if (!background) setLoading(true);
    setError(''); setRequestKey((key) => key + 1);
  }

  return { selectedUserId, student, loading, error, open, close, refresh, setStudent };
}
