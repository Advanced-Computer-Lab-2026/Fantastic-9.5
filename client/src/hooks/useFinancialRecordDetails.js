import { useEffect, useState } from 'react';
import { getFinancialRecordDetailsApi } from '../api/extraHoursApi.js';

// #101 The details of the selected extra-hours financial record. The selection is
// addressed by its type and its own id, never by a student or staff id. The result
// is kept under the key of the record it belongs to, so selecting another record
// clears the previous one instead of showing stale details.
export function useFinancialRecordDetails(selected) {
  const [result, setResult] = useState({ key: '', detail: null, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  const recordType = selected?.type ?? '';
  const recordId = selected?.id ?? '';
  const key = recordType && recordId ? `${recordType}:${recordId}` : '';

  useEffect(() => {
    if (!recordType || !recordId) return undefined;
    const controller = new AbortController();
    getFinancialRecordDetailsApi(recordType, recordId, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setResult({ key: `${recordType}:${recordId}`, detail, error: '' });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setResult({ key: `${recordType}:${recordId}`, detail: null, error: requestError.message });
        }
      });
    return () => controller.abort();
  }, [recordType, recordId, reloadKey]);

  const detail = result.key === key ? result.detail : null;
  const error = result.key === key ? result.error : '';
  const loading = Boolean(key) && detail === null && error === '';

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return { detail, loading, error, refresh };
}
