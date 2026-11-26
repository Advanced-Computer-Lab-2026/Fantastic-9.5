import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePopover } from '../hooks/usePopover.js';
import { Icon } from './Icon.jsx';
import './Select.css';

const SEARCH_THRESHOLD = 9;
const normalise = (text) => String(text ?? '').toLowerCase();

// The site's dropdown (replaces <select>). A button shows the chosen option; its list opens in a
// floating panel with keyboard support (arrows, Home/End, type-ahead, Enter, Escape, Tab). Long lists
// get a filter box. `options` is [{ value, label, description?, disabled? }]; `onChange` gets the value.
// `required` is enforced by a hidden proxy input, so native form validation still blocks submit.
export function Select({
  value, onChange, options, placeholder = 'Choose…', disabled = false, required = false,
  id, className = '', searchable, size = '', invalid = false, renderValue, menuWidth, pillLabel,
  'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy,
}) {
  const generatedId = useId();
  const buttonId = id ?? `${generatedId}-button`;
  const listId = `${generatedId}-list`;
  const { open, setOpen, triggerRef, panelRef, style } = usePopover({ minWidth: menuWidth ?? 220 });
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);

  const withSearch = searchable ?? options.length >= SEARCH_THRESHOLD;
  const selected = options.find((option) => String(option.value) === String(value ?? ''));
  const shown = useMemo(() => {
    const words = normalise(query).split(/\s+/).filter(Boolean);
    if (!words.length) return options;
    return options.filter((option) => words.every((word) =>
      normalise(option.label).includes(word) || normalise(option.description).includes(word)));
  }, [options, query]);

  // The panel mounts once it has been positioned, so focus it then rather than when `open` flips.
  const shownPanel = open && Boolean(style);
  useEffect(() => {
    if (!shownPanel) return;
    (withSearch ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
  }, [shownPanel, withSearch]);

  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function openList() {
    if (disabled) return;
    setQuery('');
    const index = options.findIndex((option) => option === selected);
    setActive(index >= 0 ? index : options.findIndex((option) => !option.disabled));
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function choose(option) {
    if (!option || option.disabled) return;
    if (String(option.value) !== String(value ?? '')) onChange(option.value);
    close();
  }

  function move(from, step) {
    if (!shown.length) return -1;
    let index = from;
    for (let tries = 0; tries < shown.length; tries += 1) {
      index = (index + step + shown.length) % shown.length;
      if (!shown[index].disabled) return index;
    }
    return from;
  }

  function onListKeyDown(event) {
    const { key } = event;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => move(index < 0 && key === 'ArrowUp' ? 0 : index, key === 'ArrowDown' ? 1 : -1));
    } else if (key === 'Home' || key === 'End') {
      if (event.target === searchRef.current) return;
      event.preventDefault();
      setActive(key === 'Home' ? move(-1, 1) : move(shown.length, -1));
    } else if (key === 'Enter') {
      event.preventDefault();
      choose(shown[active]);
    } else if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // keep a surrounding dialog open
      close();
    } else if (key === 'Tab') {
      close(false);
    } else if (!withSearch && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 600 ? typed.current.text : '') + key.toLowerCase(), at: now };
      const match = shown.findIndex((option) => !option.disabled && normalise(option.label).startsWith(typed.current.text));
      if (match >= 0) setActive(match);
    }
  }

  function onButtonKeyDown(event) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      openList();
    }
  }

  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;
  // Filter-pill variant: reads "Status" until a value is chosen, then "Status: Pending" and is highlighted.
  const pill = pillLabel !== undefined;
  const pillActive = pill && selected && selected.value !== '';
  const classes = ['select', size === 'sm' && 'select-sm', invalid && 'is-invalid', pill && 'select-pill',
    pillActive && 'is-active', className].filter(Boolean).join(' ');

  return <div className={classes}>
    <button ref={triggerRef} id={buttonId} type="button" className="select-trigger" disabled={disabled}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid || undefined}
      onClick={() => (open ? close() : openList())} onKeyDown={onButtonKeyDown}>
      {pill ? <span className="select-value">
        {pillLabel}{pillActive && <>: <strong>{renderValue ? renderValue(selected) : selected.label}</strong></>}
      </span> : <span className={`select-value${selected && selected.value !== '' ? '' : ' is-placeholder'}`}>
        {selected ? (renderValue ? renderValue(selected) : selected.label) : placeholder}
      </span>}
      <Icon name="chevronDown" size={16} className="select-chevron" />
    </button>
    {required && <input className="select-proxy" tabIndex={-1} aria-hidden="true" required value={value ?? ''}
      onChange={() => {}} onInvalid={() => triggerRef.current?.focus()} />}
    {/* Most dropdowns sit inside a <label>: a click in the panel would bubble to it, and the label would
        "click" the trigger again and reopen the list. Cancelling the click's default stops that. */}
    {open && style && <div ref={panelRef} className="select-panel" style={style} onClick={(event) => event.preventDefault()}>
      {withSearch && <div className="select-search">
        <Icon name="search" size={16} />
        <input ref={searchRef} type="text" value={query} placeholder="Type to filter" aria-label="Filter options"
          role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={activeId} autoComplete="off"
          onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onListKeyDown} />
      </div>}
      <ul ref={listRef} id={listId} role="listbox" tabIndex={withSearch ? undefined : -1} className="select-list"
        aria-labelledby={labelledBy ?? buttonId} aria-activedescendant={withSearch ? undefined : activeId}
        onKeyDown={withSearch ? undefined : onListKeyDown}>
        {shown.length === 0 && <li className="select-empty" role="presentation">No option matches “{query.trim()}”.</li>}
        {shown.map((option, index) => {
          const isSelected = option === selected;
          return <li key={`${option.value}`} id={`${listId}-${index}`} data-index={index} role="option"
            aria-selected={isSelected} aria-disabled={option.disabled || undefined}
            className={`select-option${index === active ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
            onPointerDown={(event) => event.preventDefault()} onPointerEnter={() => !option.disabled && setActive(index)}
            onClick={() => choose(option)}>
            <span className="select-option-text">
              <span>{option.label}</span>
              {option.description && <span className="select-option-description">{option.description}</span>}
            </span>
            {isSelected && <Icon name="check" size={16} className="select-check" />}
          </li>;
        })}
      </ul>
    </div>}
  </div>;
}
