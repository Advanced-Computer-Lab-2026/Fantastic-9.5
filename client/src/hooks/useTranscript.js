import { useEffect, useRef, useState } from 'react';
import { getTranscriptApi } from '../api/studentsApi.js';
import { createTranscriptPdf, saveTranscriptPdf } from '../utils/transcriptPdf.js';

export function useTranscript(studentId, academicYear) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [downloadState, setDownloadState] = useState(null);
  const controllerRef = useRef(null);
  const key = `${studentId}:${academicYear}:${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    if (academicYear) getTranscriptApi(studentId, academicYear, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [studentId, academicYear, key]);

  async function download() {
    const controller = controllerRef.current;
    if (!result?.data || result.key !== key || downloadState?.busy || !controller || controller.signal.aborted) return;
    setDownloadState({ key, busy: true });
    try {
      // Recheck the session and ownership before exporting, then display the same fresh data.
      const data = await getTranscriptApi(studentId, academicYear, controller.signal);
      if (controller.signal.aborted) return;
      setResult({ key, data });
      const pdf = await createTranscriptPdf(data);
      if (controller.signal.aborted) return;
      saveTranscriptPdf(pdf, data);
      setDownloadState({ key, notice: `Transcript PDF downloaded for ${academicYear}.` });
    } catch (error) {
      if (!controller.signal.aborted) setDownloadState({ key, error: error.message || 'Could not create the PDF. Try downloading again.' });
    }
  }

  const current = result?.key === key;
  const currentDownload = downloadState?.key === key ? downloadState : null;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: Boolean(academicYear) && !current,
    downloading: Boolean(currentDownload?.busy), downloadError: currentDownload?.error, notice: currentDownload?.notice,
    download, retry: () => setRevision((value) => value + 1) };
}
