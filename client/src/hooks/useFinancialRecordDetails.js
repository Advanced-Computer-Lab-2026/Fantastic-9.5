import { useEffect, useState } from 'react';
import { getFinancialRecordDetailsApi } from '../api/extraHoursApi.js';

// #101 The details of the selected extra-hours financial record. The selection is
// addressed by its type and its own id, never by a student or staff id. The result
// is kept under the key of the record it belongs to, so selecting another record
// clears the previous one instead of showing stale details. `status` is the HTTP
// status of a failed read, so a missing or unauthorized record can be explained
// instead of being retried.
export function useFinancialRecordDetails(selected, fetchDetails = getFinancialRecordDetailsApi) {
  const [result, setResult] = useState({ key: '', detail: null, error: '', status: 0 });
  const [reloadKey, setReloadKey] = useState(0);

  const recordType = selected?.type ?? '';
  const recordId = selected?.id ?? '';
  const key = recordType && recordId ? `${recordType}:${recordId}` : '';

  useEffect(() => {
    if (!recordType || !recordId) return undefined;
    const controller = new AbortController();
    fetchDetails(recordType, recordId, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setResult({ key: `${recordType}:${recordId}`, detail, error: '', status: 0 });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setResult({
            key: `${recordType}:${recordId}`, detail: null,
            error: requestError.message, status: requestError.status ?? 0,
          });
        }
      });
    return () => controller.abort();
  }, [recordType, recordId, reloadKey, fetchDetails]);

  const detail = result.key === key ? result.detail : null;
  const error = result.key === key ? result.error : '';
  const status = result.key === key ? result.status : 0;
  const loading = Boolean(key) && detail === null && error === '';

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return { detail, loading, error, status, refresh };
}
