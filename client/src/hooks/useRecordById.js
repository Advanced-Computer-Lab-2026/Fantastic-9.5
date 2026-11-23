import { useEffect, useState } from 'react';

// The record whose details page is open. Uses the row already loaded in the list when there is one;
// otherwise (a direct link or a reload) fetches it with `fetchRecord(id, signal)`.
export function useRecordById(id, loadedRow, fetchRecord) {
  const [fetched, setFetched] = useState({ id: '', record: null, error: '' });
  const needsFetch = Boolean(id) && !loadedRow;

  useEffect(() => {
    if (!needsFetch) return undefined;
    const controller = new AbortController();
    fetchRecord(id, controller.signal)
      .then((record) => { if (!controller.signal.aborted) setFetched({ id, record, error: '' }); })
      .catch((error) => { if (!controller.signal.aborted) setFetched({ id, record: null, error: error.message }); });
    return () => controller.abort();
  }, [needsFetch, id, fetchRecord]);

  if (!id) return { record: null, loading: false, error: '' };
  if (loadedRow) return { record: loadedRow, loading: false, error: '' };
  const current = fetched.id === id;
  return { record: current ? fetched.record : null, loading: !current, error: current ? fetched.error : '' };
}
