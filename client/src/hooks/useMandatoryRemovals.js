import { useEffect, useState } from 'react';
import { getRemovalsApi, requestRemovalApi, decideRemovalApi } from '../api/mandatoryRemovalsApi.js';

export function useMandatoryRemovals(studentId, onChanged) {
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: null, error: '' });
  const [feedback, setFeedback] = useState({ error: '', notice: '' });
  const [saving, setSaving] = useState(false);
  const key = `${studentId}:${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    getRemovalsApi(studentId, controller.signal).then((data) => { if (!controller.signal.aborted) setLoaded({ key, data, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setLoaded({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [studentId, key]);
  async function act(action, notice) {
    setSaving(true); setFeedback({ error: '', notice: '' });
    try {
      const data = await action();
      setLoaded({ key, data, error: '' }); setFeedback({ error: '', notice }); onChanged?.();
      return true;
    } catch (error) { setFeedback({ error: error.message, notice: '' }); return false; }
    finally { setSaving(false); }
  }
  return { data: loaded.key === key ? loaded.data : null, loading: loaded.key !== key, saving,
    error: feedback.error || loaded.error, notice: feedback.notice,
    reload: () => { setFeedback({ error: '', notice: '' }); setRevision((value) => value + 1); },
    submit: (body) => act(() => requestRemovalApi(studentId, body), 'Removal requested. The course stays mandatory until the Coordinator approves.'),
    decide: (request, body) => act(() => decideRemovalApi(studentId, request.id, { ...body, expectedVersion: request.version }),
      body.decision === 'approved' ? 'Removal approved. The course and its reserved seats were removed from the unprocessed schedule. Review and share the updated draft when it is ready.'
        : 'Removal rejected. The course remains mandatory.'),
  };
}
