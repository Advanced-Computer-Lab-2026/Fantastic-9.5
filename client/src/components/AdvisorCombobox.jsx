import { useId, useRef, useState } from 'react';
import './AdvisorSearchBox.css';

const words = (text) => text.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (advisor, query) => words(query).every((word) =>
  advisor.fullName.toLowerCase().includes(word) || advisor.email.toLowerCase().includes(word));

// Editable combobox over an already loaded advisor list (#14, UI rule 17). Typing filters by name or
// email; a choice is only made explicitly (Enter on the highlighted option, or a click). Escape, Tab
// or a click elsewhere closes the list and restores the chosen advisor's name without changing it.
export function AdvisorCombobox({ id, advisors, value, currentAdvisorId, onSelect, disabled, describedBy, emptyOptionLabel }) {
  const listId = useId();
  const box = useRef(null);
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = advisors.find((advisor) => advisor.userId === value);
  const matching = typed ? advisors.filter((advisor) => matches(advisor, query)) : advisors;
  const shown = emptyOptionLabel
    ? [{ userId: '', fullName: emptyOptionLabel, email: '', isEmpty: true }, ...matching]
    : matching;
  const inputValue = typed ? query : selected?.fullName ?? emptyOptionLabel ?? '';

  function openList() {
    if (disabled) return;
    setOpen(true);
    const selectedIndex = shown.findIndex((advisor) => advisor.userId === value);
    setActive(selectedIndex < 0 ? 0 : selectedIndex);
  }
  function dismiss() {
    setOpen(false);
    setActive(-1);
    setTyped(false);
  }
  function choose(advisor) {
    onSelect(advisor.userId);
    dismiss();
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { openList(); return; }
      if (!shown.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + shown.length) % shown.length);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (shown[active]) choose(shown[active]);
    } else if (event.key === 'Escape' && (open || typed)) {
      event.preventDefault();
      dismiss();
    } else if (event.key === 'Tab' && open) {
      dismiss();
    }
  }

  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;

  return <div className="advisor-search" ref={box}
    onBlur={(event) => { if (!box.current?.contains(event.relatedTarget)) dismiss(); }}>
    <input id={id} className="form-input" type="text" role="combobox" autoComplete="off" spellCheck={false}
      placeholder="Search by name or email, e.g. Rana Mansour" value={inputValue} disabled={disabled}
      aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={activeId}
      aria-describedby={describedBy}
      onChange={(event) => { setQuery(event.target.value); setTyped(true); setOpen(true); setActive(0); }}
      onClick={openList} onKeyDown={onKeyDown} />
    {open && <ul id={listId} role="listbox" className="advisor-search-list" aria-label="Eligible advisors">
      {!shown.length ? <li className="advisor-search-state" role="presentation">
        No advisor matches “{query.trim()}”. Search by part of a name or email.
      </li> : shown.map((advisor, index) => <li key={advisor.userId} id={`${listId}-${index}`} role="option"
        aria-selected={index === active} className={`advisor-search-option${index === active ? ' is-active' : ''}`}
        onPointerDown={(event) => event.preventDefault()} onClick={() => choose(advisor)} onPointerEnter={() => setActive(index)}>
        <span className="advisor-search-name">
          <strong>{advisor.fullName}</strong>
          <span>{advisor.email}</span>
        </span>
        {advisor.isEmpty ? null : advisor.userId === currentAdvisorId ? <span className="badge badge-mint">Current advisor</span>
          : advisor.userId === value ? <span className="badge badge-butter">Chosen</span> : null}
      </li>)}
    </ul>}
  </div>;
}
