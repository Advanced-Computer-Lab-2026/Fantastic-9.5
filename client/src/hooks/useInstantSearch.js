import { useMemo, useState } from 'react';
import { matchesSearch } from '../utils/search.js';

// Filters an already-loaded list on every keystroke. `getFields(item)` returns the text(s) to
// search and must be a stable function (define it outside the component), because it is a
// dependency of the memoised result.
export function useInstantSearch(items, getFields) {
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => (query.trim() ? items.filter((item) => matchesSearch(query, getFields(item))) : items),
    [items, query, getFields],
  );
  return { query, setQuery, results, searching: query.trim() !== '' };
}
