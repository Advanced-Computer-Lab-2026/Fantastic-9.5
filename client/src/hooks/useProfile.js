import { useEffect, useState } from 'react';
import { getOwnProfileApi } from '../api/usersApi.js';

export function useProfile() {
  const [state, setState] = useState({ profile: null, loading: true, error: '' });
  const [requestKey, setRequestKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getOwnProfileApi(controller.signal)
      .then((profile) => {
        if (!controller.signal.aborted) setState({ profile, loading: false, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ profile: null, loading: false, error: error.message });
      });
    return () => controller.abort();
  }, [requestKey]);

  function retry() {
    setState({ profile: null, loading: true, error: '' });
    setRequestKey((key) => key + 1);
  }
  return { ...state, retry };
}
