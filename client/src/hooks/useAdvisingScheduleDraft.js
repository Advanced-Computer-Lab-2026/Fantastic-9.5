import { useCallback, useEffect, useState } from 'react';
import { addEligibleCourseApi, createAdvisingDraftApi, getAdvisingDraftApi, selectMandatoryCoursesApi } from '../api/advisingScheduleApi.js';

export function useAdvisingScheduleDraft(studentId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const reload = useCallback(async (signal) => {
    setLoading(true); setError('');
    try { setData(await getAdvisingDraftApi(studentId, signal)); }
    catch (failure) { if (!signal?.aborted) setError(failure.message); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [studentId]);
  useEffect(() => { const controller = new AbortController(); reload(controller.signal); return () => controller.abort(); }, [reload]);
  async function act(action, successMessage) {
    setSaving(true); setError(''); setNotice('');
    try { setData(await action()); setNotice(successMessage); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }
  return {
    data, loading, saving, error, notice, reload: () => reload(),
    start: () => act(() => createAdvisingDraftApi(studentId), 'Draft opened. Your changes are saved as you edit.'),
    selectMandatory: (ids) => act(() => selectMandatoryCoursesApi(studentId, ids, data?.schedule?.version), 'Mandatory course selection saved.'),
    addCourse: (id) => act(() => addEligibleCourseApi(studentId, id, data?.schedule?.version), 'Course added to the draft.'),
  };
}
