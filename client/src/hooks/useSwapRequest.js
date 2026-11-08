import { useEffect, useState } from 'react';
import { createSwapRequestApi, getSwapRequestApi } from '../api/schedulesApi.js';

// #35: whole-schedule swap request state for the signed-in normal student — the
// read-only current group and schedule, the eligible destination groups and the
// active request, plus the multi-select and submit actions.
export function useSwapRequest() {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState([]); // desired group numbers
  const [previewId, setPreviewId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSwapRequestApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  function refresh(clearSelections = true) {
    if (clearSelections) setSelected([]);
    setPreviewId(''); setFormError(''); setSuccess('');
    setLoading(true); setRefreshKey((key) => key + 1);
  }

  function toggle(groupNumber) {
    setFormError(''); setSuccess('');
    setSelected((current) => current.includes(groupNumber)
      ? current.filter((chosen) => chosen !== groupNumber)
      : [...current, groupNumber]);
  }

  async function submit() {
    if (!data) return;
    if (!selected.length) {
      setFormError('Select at least one desired group before submitting.'); return;
    }
    setSubmitting(true); setFormError(''); setSuccess('');
    try {
      await createSwapRequestApi(selected);
      setSuccess('Your whole-schedule swap request was submitted.');
      refresh(false);
    } catch (submitError) {
      setFormError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  const groups = (data?.groups ?? []).map((group) => ({ ...group, _id: group.templateId }));
  const eligibleNumbers = new Set(groups.map((group) => group.groupNumber));
  return {
    data, groups, selected, canSubmit: Boolean(data?.canSubmit && groups.length && !data?.request),
    eligibleNumbers,
    preview: groups.find((group) => group._id === previewId) ?? null,
    weekDays: data?.weekDays ?? [],
    loading, error, formError, success, submitting,
    refresh, toggle, selectPreview: setPreviewId, submit,
  };
}
