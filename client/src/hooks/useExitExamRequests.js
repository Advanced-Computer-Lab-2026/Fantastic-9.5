import { useEffect, useState } from 'react';
import { getExitExamOptionsApi, requestExitExamApi } from '../api/exitExamsApi.js';

// Loads exit-exam eligibility and requests for one student and submits a new request (#108).
export function useExitExamRequests(studentId) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getExitExamOptionsApi(studentId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ studentId, revision, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ studentId, revision, error: error.message }); });
    return () => controller.abort();
  }, [studentId, revision]);

  const current = result?.studentId === studentId && result.revision === revision;
  const refresh = () => { setSendError(''); setRevision((value) => value + 1); };

  async function requestExitExam({ course, reasonType, reason }) {
    setSending(true); setSendError(''); setSent(false);
    try {
      await requestExitExamApi({ student: studentId, course, reasonType, reason });
      setSent(true);
      setRevision((value) => value + 1);
      return true;
    } catch (error) {
      setSendError(error.message);
      return false;
    } finally {
      setSending(false);
    }
  }

  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    refresh, requestExitExam, sending, sendError, sent };
}
