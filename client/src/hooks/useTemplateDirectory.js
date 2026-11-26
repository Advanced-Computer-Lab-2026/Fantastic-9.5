import { useEffect, useState } from 'react';
import { getTemplateOptionsApi, listTemplatesApi } from '../api/scheduleTemplatesApi.js';

const emptyFilters = { term: '', major: '', semester: '', groupNumber: '' };
const FILTERS_KEY = 'template-directory-filters';
function savedFilters() {
  try { return { ...emptyFilters, ...JSON.parse(window.sessionStorage.getItem(FILTERS_KEY)) }; }
  catch { return { ...emptyFilters }; }
}

// `ignoreFilters` lists every template while keeping the chosen filters for when the user goes back to them.
export function useTemplateDirectory(ignoreFilters = false) {
  // Kept for the tab's session so coming Back from a template restores them.
  const [filters, setFilters] = useState(savedFilters);
  useEffect(() => {
    try { window.sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters)); } catch { /* best effort */ }
  }, [filters]);
  const [options, setOptions] = useState({ terms: [], majors: [], semesters: [] });
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getTemplateOptionsApi({}, controller.signal), listTemplatesApi(ignoreFilters ? emptyFilters : filters, controller.signal)])
      .then(([metadata, records]) => {
        if (controller.signal.aborted) return;
        setOptions(metadata); setTemplates(records); setError('');
      }).catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.message);
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, ignoreFilters, refreshKey]);

  function setFilter(name, value) {
    setLoading(true); setError('');
    setFilters((current) => ({ ...current, [name]: value }));
  }
  function clearFilters() { setLoading(true); setError(''); setFilters({ ...emptyFilters }); }
  function refresh() { setLoading(true); setError(''); setRefreshKey((key) => key + 1); }
  return { filters, options, templates, loading, error, setFilter, clearFilters, refresh };
}
