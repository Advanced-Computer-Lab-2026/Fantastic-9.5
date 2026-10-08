import { useEffect, useRef, useState } from 'react';
import { lookupAdvisorApi, addAdvisorApi, removeAdvisorApi } from '../api/advisorsApi.js';

function isAdvisorEmail(value) {
  return /^[^\s@]+@guc\.edu\.eg$/i.test(value.trim());
}

function lookupState(loading = false) {
  return { advisor: null, loading, error: '', saveError: '', notice: '' };
}

export function useAdvisorManagement() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState(lookupState);
  const [requestKey, setRequestKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const lookupController = useRef(null);
  const mutationController = useRef(null);

  useEffect(() => {
    if (!isAdvisorEmail(email)) return;
    const controller = new AbortController();
    lookupController.current = controller;
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      lookupAdvisorApi(email.trim().toLowerCase(), controller.signal)
        .then(({ advisor }) => {
          if (!controller.signal.aborted) setState({ ...lookupState(), advisor });
        })
        .catch((error) => {
          if (!controller.signal.aborted) setState({ ...lookupState(), error: error.message });
        });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [email, requestKey]);

  useEffect(() => () => mutationController.current?.abort(), []);

  function changeEmail(value) {
    if (mutationController.current) return;
    lookupController.current?.abort();
    setEmail(value);
    setState(lookupState(isAdvisorEmail(value)));
  }

  function refresh() {
    if (mutationController.current || !isAdvisorEmail(email)) return;
    lookupController.current?.abort();
    setState(lookupState(true));
    setRequestKey((key) => key + 1);
  }

  async function changeMembership() {
    const advisor = state.advisor;
    if (!advisor || state.loading || mutationController.current
      || (!advisor.isInAdvisingSystem && !advisor.isActive)) return;
    const controller = new AbortController();
    mutationController.current = controller;
    setSaving(true);
    setState((current) => ({ ...current, saveError: '', notice: '' }));
    try {
      const action = advisor.isInAdvisingSystem ? removeAdvisorApi : addAdvisorApi;
      const result = await action(advisor.email, controller.signal);
      if (!controller.signal.aborted) {
        setState({ ...lookupState(), advisor: result.advisor,
          notice: result.advisor.isInAdvisingSystem
            ? `${advisor.fullName} has been added to the advising system.`
            : `${advisor.fullName} has been removed. Their student assignments and history have been kept.` });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setState((current) => ({ ...current, advisor: error.status === 409 ? null : current.advisor,
          saveError: error.message, notice: '' }));
      }
    } finally {
      mutationController.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return { ...state, email, validEmail: isAdvisorEmail(email), saving, changeEmail, refresh, changeMembership };
}
