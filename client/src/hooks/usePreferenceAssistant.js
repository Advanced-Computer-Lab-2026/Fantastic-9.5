import { useState } from 'react';
import { interpretPreferencesApi } from '../api/preferencesApi.js';

// Student preference assistant: the note's text in, suggested preference items out (each can be unticked before adding).
export function usePreferenceAssistant() {
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function suggest(text) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await interpretPreferencesApi(text);
      setResult(next);
      setSelected(next.items.map((_, index) => index));
    } catch (failure) {
      setError(failure.message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (index) => setSelected((current) => (current.includes(index)
    ? current.filter((value) => value !== index) : [...current, index].sort((a, b) => a - b)));

  return {
    result, selected, toggle, busy, error, suggest,
    dismissError: () => setError(''),
    chosenItems: () => (result?.items ?? []).filter((_, index) => selected.includes(index)),
    clear: () => { setResult(null); setSelected([]); },
  };
}
