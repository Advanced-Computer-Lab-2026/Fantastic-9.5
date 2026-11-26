import { useEffect, useState } from 'react';
import { completeSwapRequestApi, getSwapCandidatesApi } from '../api/schedulesApi.js';

// #36: open whole-schedule swap requests the signed-in normal student can
// complete — same subjects, same term, requester's desired groups include the
// student's group. The list is anonymous on purpose. #37 adds the completion
// action with confirmation, error mapping and list refresh.
export function useSwapCandidates() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [completingId, setCompletingId] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSwapCandidatesApi(controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  function refresh() {
    setExpandedId(''); setFormError(''); setSuccess(''); setError('');
    setLoading(true); setRefreshKey((key) => key + 1);
  }

  function toggleExpanded(id) {
    setExpandedId((current) => (current === id ? '' : id));
  }

  async function complete(candidate) {
    setFormError(''); setSuccess(''); setCompletingId(candidate.id);
    try {
      const result = await completeSwapRequestApi(candidate.id);
      refresh();
      setSuccess(result.message || 'The whole-schedule swap was completed.');
      return true;
    } catch (completeError) {
      setFormError(completeError.message);
      return false;
    } finally {
      setCompletingId('');
    }
  }

  return {
    data, requests: data?.requests ?? [], message: data?.message ?? '',
    weekDays: data?.weekDays ?? [],
    loading, error, formError, success, completingId, expandedId,
    refresh, toggleExpanded, complete,
  };
}
