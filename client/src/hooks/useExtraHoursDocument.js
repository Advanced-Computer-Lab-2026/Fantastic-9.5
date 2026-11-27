import { useEffect, useRef, useState } from 'react';
import { getExtraHoursDocumentApi } from '../api/extraHoursApi.js';
import { createExtraHoursDocumentPdf, getExtraHoursDocumentContent, saveExtraHoursDocumentPdf } from '../utils/extraHoursDocument.js';

export function useExtraHoursDocument(id, expectedReference) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const download = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getExtraHoursDocumentApi(id, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setRecord(data.document?.reference === expectedReference ? data.document : null); })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); download.current?.abort(); };
  }, [id, expectedReference, refreshKey]);

  function reload() {
    if (download.current) return;
    setError(''); setRecord(null); setLoading(true); setRefreshKey((key) => key + 1);
  }

  async function save() {
    if (!record || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setDownloading(true);
    setError('');
    try {
      const data = await getExtraHoursDocumentApi(id, controller.signal);
      if (controller.signal.aborted) return;
      if (data.document?.reference !== expectedReference) {
        setRecord(null);
        return;
      }
      setRecord(data.document);
      if (!data.document) return;
      const content = getExtraHoursDocumentContent(data.document);
      const pdf = await createExtraHoursDocumentPdf(content);
      if (!controller.signal.aborted) saveExtraHoursDocumentPdf(pdf, content);
    } catch (reason) {
      if (!controller.signal.aborted) setError(`Could not download the PDF. ${reason.message}`);
    } finally {
      if (!controller.signal.aborted) { download.current = null; setDownloading(false); }
    }
  }

  return { record, loading, downloading, error, reload, save };
}
