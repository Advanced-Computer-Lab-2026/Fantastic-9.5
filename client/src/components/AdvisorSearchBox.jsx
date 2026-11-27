import { useEffect, useId, useRef, useState } from 'react';
import { searchAdvisorsApi } from '../api/advisorsApi.js';
import './AdvisorSearchBox.css';

// Focus shows every advisor; typing a name or email narrows the dropdown. Pick one from the list. Choosing one calls `onSelect`
// with the advisor (their email then drives the lookup). A full email typed by hand still works.
export function AdvisorSearchBox({ value, onChange, onSelect, disabled }) {
  const listId = useId();
  const [results, setResults] = useState({ query: '', advisors: [], error: '', pending: true });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const box = useRef(null);
  const query = value.trim();
  const loading = results.query !== query || results.pending;
  const advisors = results.query === query ? results.advisors : [];

  // Loads the full list while the box is empty (shown on focus), and the matches as you type.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchAdvisorsApi(query, controller.signal)
        .then(({ advisors: found }) => { if (!controller.signal.aborted) setResults({ query, advisors: found, error: '' }); })
        .catch((error) => { if (!controller.signal.aborted) setResults({ query, advisors: [], error: error.message }); });
    }, query ? 200 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, attempt]);

  // Close when focus or a click leaves the search box.
  useEffect(() => {
    const close = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  // Opening the dropdown retries a failed load (e.g. while the server was restarting).
  function openList() {
    setOpen(true);
    if (results.error) { setResults((current) => ({ ...current, error: '', pending: true })); setAttempt((count) => count + 1); }
  }

  function choose(advisor) {
    onSelect(advisor);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { openList(); return; }
      if (!advisors.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + advisors.length) % advisors.length);
    } else if (event.key === 'Enter' && open && active >= 0 && advisors[active]) {
      event.preventDefault();
      choose(advisors[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  const showList = open;
  const activeId = showList && active >= 0 ? `${listId}-${active}` : undefined;

  return <div className="advisor-search" ref={box}>
    <input id="advisor-email" className="form-input advisor-email" type="text" role="combobox"
      autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Name or email, e.g. Amr Talaat"
      value={value} disabled={disabled}
      aria-expanded={showList} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={activeId}
      onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }}
      onFocus={openList} onClick={openList} onKeyDown={onKeyDown} />
    {showList && <ul id={listId} role="listbox" className="advisor-search-list" aria-label="Matching advisors">
      {loading ? <li className="advisor-search-state" role="presentation">Searching…</li>
        : results.error ? <li className="advisor-search-state" role="presentation">{results.error}</li>
          : !advisors.length ? <li className="advisor-search-state" role="presentation">{query ? 'No advisors match' : 'No advisors'}</li>
            : advisors.map((advisor, index) => <li key={advisor.userId} id={`${listId}-${index}`} role="option"
              aria-selected={index === active} className={`advisor-search-option${index === active ? ' is-active' : ''}`}
              onPointerDown={(event) => event.preventDefault()} onClick={() => choose(advisor)} onPointerEnter={() => setActive(index)}>
              <span className="advisor-search-name">
                <strong>{advisor.fullName}</strong>
                <span>{advisor.email}</span>
              </span>
              <span className={`badge ${advisor.isInAdvisingSystem ? 'badge-mint' : 'badge-cloud'}`}>
                {advisor.isInAdvisingSystem ? 'In advising system' : advisor.isActive ? 'Not in system' : 'Deactivated'}
              </span>
            </li>)}
    </ul>}
  </div>;
}
