import { useEffect, useState } from 'react';
import { getGroupOptionsApi, assignGroupApi } from '../api/schedulesApi.js';

export function useGroupAssignment(studentId) {
  const [term, setTerm] = useState('');
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getGroupOptionsApi(studentId, term, controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [studentId, term, refreshKey]);

  function refresh() {
    setSelectedId(''); setLoading(true); setError(''); setSaveError(''); setRefreshKey((key) => key + 1);
  }
  function changeTerm(value) {
    setTerm(value); setSelectedId(''); setData(null); setLoading(true); setError(''); setSaveError(''); setNotice('');
  }
  const selected = data?.templates.find((item) => item._id === selectedId);
  async function assign() {
    if (!selected || selected.assignmentError || loading || saving) return;
    setSaving(true); setSaveError(''); setNotice('');
    try {
      const result = await assignGroupApi(studentId, { term: data.term, template: selected._id,
        expectedTemplateVersion: selected.__v ?? 0, expectedScheduleVersion: data.currentAssignment?.version ?? null });
      setNotice(`Group ${result.groupNumber} assigned. The student’s schedule is processed and its seats are reserved.`);
      refresh();
    } catch (requestError) { setSaveError(requestError.message); }
    finally { setSaving(false); }
  }
  return { data, selected, loading, error, saving, saveError, notice, refresh, changeTerm, assign,
    select: (id) => { setSelectedId(id); setSaveError(''); setNotice(''); } };
}
