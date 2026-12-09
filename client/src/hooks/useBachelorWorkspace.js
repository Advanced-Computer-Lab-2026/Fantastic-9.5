import { useEffect, useState } from 'react';
import { bachelorRequest } from '../api/bachelorProjectsApi.js';

export function useBachelorWorkspace(seasonId) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState({ busy: false, error: '', message: '' });
  useEffect(() => {
    const controller = new AbortController();
    bachelorRequest(seasonId ? `/${seasonId}` : '', { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ seasonId, revision, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ seasonId, revision, error: error.message });
    });
    return () => controller.abort();
  }, [seasonId, revision]);
  const current = state?.seasonId === seasonId && state.revision === revision ? state : null;
  const reload = () => setRevision((value) => value + 1);
  async function save(path, body, message, method = 'POST') {
    if (feedback.busy) return false;
    setFeedback({ busy: true, error: '', message: '' });
    try {
      await bachelorRequest((seasonId ? `/${seasonId}` : '') + path, { method, body });
      setFeedback({ busy: false, error: '', message });
      reload();
      return true;
    } catch (error) {
      setFeedback({ busy: false, error: error.message, message: '' });
      return false;
    }
  }
  return { data: current?.data, loading: !current, error: current?.error, feedback, save, reload };
}
