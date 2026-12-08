import { useCallback, useEffect, useState } from 'react';

const VIEW_KEY = 'seat-management-view';
const SCROLL_KEY = 'seat-management-scroll';

export const EMPTY_FILTERS = { query: '', major: '', semester: '' };
const DEFAULT_VIEW = { tab: 'needs', ...EMPTY_FILTERS, subject: '', expanded: [], pane: 'subjects' };

function read(key) {
  try { return JSON.parse(window.sessionStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* best effort */ }
}

// The overview's tab, filters, chosen subject, open semesters and (on phones) visible pane, kept for the
// browser tab's session so leaving for a group page or another page and coming back restores them.
export function useSeatOverviewState() {
  const [view, setView] = useState(() => ({ ...DEFAULT_VIEW, ...read(VIEW_KEY) }));
  useEffect(() => { write(VIEW_KEY, view); }, [view]);
  const update = useCallback((patch) => setView((current) => ({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) })), []);
  return [view, update];
}

// Where the overview was scrolled when a group was opened, so returning puts the coordinator back there.
export const rememberScroll = (position) => write(SCROLL_KEY, position);
export function takeScroll() {
  const position = read(SCROLL_KEY);
  write(SCROLL_KEY, null);
  return position;
}
