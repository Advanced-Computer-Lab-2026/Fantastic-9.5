import { useEffect, useState } from 'react';
import { getCopilotActivityApi, getCopilotActivityRunApi } from '../api/copilotActivityApi.js';
import { useDebouncedValue } from './useDebouncedValue.js';

// One page of Copilot runs for the current term. Typing waits briefly; any filter change returns to page 1.
export function useCopilotActivity() {
  const [search, setSearchValue] = useState('');
  const [outcome, setOutcomeValue] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const debounced = useDebouncedValue(search.trim());
  const key = `${debounced}|${outcome}|${page}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getCopilotActivityApi({ search: debounced, outcome, page }, controller.signal)
      .then((data) => setResult({ key, data, error: '' }))
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, debounced, outcome, page]);

  const current = result?.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: !current,
    search, setSearch: (value) => { setSearchValue(value); setPage(1); },
    outcome, setOutcome: (value) => { setOutcomeValue(value); setPage(1); },
    page, setPage,
    reload: () => setReloadKey((value) => value + 1),
  };
}

// One run with the student's details and what changed after applying.
export function useCopilotActivityRun(runId) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${runId}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    getCopilotActivityRunApi(runId, controller.signal)
      .then((data) => setResult({ key, data, error: '' }))
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, data: null, error: error.message }); });
    return () => controller.abort();
  }, [key, runId]);

  const current = result?.key === key;
  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    reload: () => setReloadKey((value) => value + 1) };
}
