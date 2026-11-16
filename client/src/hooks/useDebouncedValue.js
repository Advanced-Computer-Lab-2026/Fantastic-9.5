import { useEffect, useState } from 'react';

export const SEARCH_DELAY_MS = 300;

// `value` once it has stopped changing for `delay` ms, so a server-side search is not reloaded on
// every letter while the search box itself still updates instantly.
export function useDebouncedValue(value, delay = SEARCH_DELAY_MS) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
