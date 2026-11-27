import { useId, useState } from 'react';
import { usePopover } from '../hooks/usePopover.js';
import { FilterDrawer } from './FilterDrawer.jsx';
import { Icon } from './Icon.jsx';
import { Select } from './Select.jsx';
import './FilterChips.css';
import './FilterBar.css';

const formatDay = (value) => new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function dateRangeLabel(from, to) {
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  if (from) return `From ${formatDay(from)}`;
  if (to) return `Until ${formatDay(to)}`;
  return '';
}

const isActive = (filter) => (filter.type === 'dateRange' ? Boolean(filter.from || filter.to) : Boolean(filter.value));
const valueLabel = (filter) => (filter.type === 'dateRange' ? dateRangeLabel(filter.from, filter.to)
  : filter.options.find((option) => String(option.value) === String(filter.value))?.label ?? filter.value);
const withAll = (filter) => [{ value: '', label: filter.allLabel ?? `Any ${filter.label.toLowerCase()}` }, ...filter.options];

// A filter pill for a date range: "Submitted" opens a small panel with From/To dates.
function DateRangePill({ filter }) {
  const { open, setOpen, triggerRef, panelRef, style } = usePopover({ minWidth: 280, matchWidth: false });
  const id = useId();
  const active = isActive(filter);
  return <div className={`select select-pill${active ? ' is-active' : ''}`}>
    <button ref={triggerRef} type="button" className="select-trigger" aria-expanded={open} aria-haspopup="dialog"
      aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); } }}>
      <span className="select-value">{filter.label}{active && <>: <strong>{dateRangeLabel(filter.from, filter.to)}</strong></>}</span>
      <Icon name="chevronDown" size={16} className="select-chevron" />
    </button>
    {open && style && <div ref={panelRef} id={id} role="dialog" aria-label={`${filter.label} date range`} className="select-panel filter-date-panel" style={style}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); triggerRef.current?.focus(); } }}>
      <DateRangeFields filter={filter} autoFocus />
      <div className="filter-date-actions">
        <button type="button" className="link-button" disabled={!active} onClick={() => filter.onChange({ from: '', to: '' })}>Clear</button>
        <button type="button" className="btn-primary btn-sm" onClick={() => { setOpen(false); triggerRef.current?.focus(); }}>Done</button>
      </div>
    </div>}
  </div>;
}

function DateRangeFields({ filter, autoFocus = false }) {
  return <div className="filter-date-fields">
    <label className="form-group"><span className="form-label">From</span>
      <input className="form-input" type="date" value={filter.from} max={filter.to || undefined} autoFocus={autoFocus}
        onChange={(event) => filter.onChange({ from: event.target.value, to: filter.to })} />
    </label>
    <label className="form-group"><span className="form-label">To</span>
      <input className="form-input" type="date" value={filter.to} min={filter.from || undefined}
        onChange={(event) => filter.onChange({ from: filter.from, to: event.target.value })} />
    </label>
  </div>;
}

function FilterPill({ filter }) {
  if (filter.type === 'dateRange') return <DateRangePill filter={filter} />;
  return <Select pillLabel={filter.label} value={filter.value} onChange={filter.onChange} options={withAll(filter)}
    searchable={filter.searchable} menuWidth={240} />;
}

// The site's list toolbar (UI rules 11 and 17): a search box, filter pills that each open a small menu,
// "More filters" for the rest, and the page's own actions on the right. Under it, the result count,
// chips for filters that only live in the drawer, and Clear all.
//   search:  { value, onChange, label, placeholder }
//   filters: [{ key, label, options: [{ value, label }], value, onChange, allLabel?, inline?, searchable? }]
//            or [{ key, label, type: 'dateRange', from, to, onChange({ from, to }), inline? }]
export function FilterBar({ label, search, filters = [], summary, onClearAll, actions, inlineLimit = 4 }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pinned = filters.some((filter) => filter.inline);
  const inline = filters.length <= inlineLimit ? filters
    : pinned ? filters.filter((filter) => filter.inline) : filters.slice(0, inlineLimit - 1);
  const hidden = filters.filter((filter) => !inline.includes(filter));
  const hiddenActive = hidden.filter(isActive);
  const anyActive = Boolean(search?.value?.trim()) || filters.some(isActive);
  const activeCount = filters.filter(isActive).length;

  function clear(filter) {
    if (filter.type === 'dateRange') filter.onChange({ from: '', to: '' });
    else filter.onChange('');
  }

  return <section className="filter-bar" aria-label={label}>
    <div className="filter-bar-row">
      {search && <label className="filter-bar-search">
        <Icon name="search" size={18} />
        <input type="search" value={search.value} placeholder={search.placeholder} aria-label={search.label}
          autoComplete="off" spellCheck="false" onChange={(event) => search.onChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape' && search.value) search.onChange(''); }} />
      </label>}
      {(inline.length > 0 || hidden.length > 0) && <div className="filter-bar-pills" role="group" aria-label="Filters">
        {inline.map((filter) => <FilterPill key={filter.key} filter={filter} />)}
        {hidden.length > 0 && <button type="button" className={`filter-more${hiddenActive.length ? ' is-active' : ''}`}
          onClick={() => setDrawerOpen(true)} aria-haspopup="dialog">
          <Icon name="filter" size={16} />More filters{hiddenActive.length ? ` · ${hiddenActive.length}` : ''}
        </button>}
      </div>}
      {actions && <div className="filter-bar-actions">{actions}</div>}
    </div>
    <div className="filter-bar-status">
      {summary != null && <p className="filter-bar-summary" role="status" aria-live="polite">{summary}</p>}
      {hiddenActive.length > 0 && <ul className="filter-chips" aria-label="Other active filters">
        {hiddenActive.map((filter) => <li key={filter.key}>
          <button type="button" className="filter-chip" onClick={() => clear(filter)} aria-label={`Remove filter ${filter.label}: ${valueLabel(filter)}`}>
            {filter.label}: {valueLabel(filter)} <Icon name="close" size={14} />
          </button>
        </li>)}
      </ul>}
      {anyActive && onClearAll && <button type="button" className="link-button filter-bar-clear" onClick={onClearAll}>Clear all</button>}
    </div>
    {hidden.length > 0 && <FilterDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} onClear={onClearAll}
      activeCount={activeCount} resultLabel="Show results">
      {filters.map((filter) => filter.type === 'dateRange'
        ? <fieldset className="filter-drawer-range" key={filter.key}><legend className="form-label">{filter.label}</legend>
          <DateRangeFields filter={filter} /></fieldset>
        : <label className="form-group" key={filter.key}><span className="form-label">{filter.label}</span>
          <Select value={filter.value} onChange={filter.onChange} options={withAll(filter)} searchable={filter.searchable} />
        </label>)}
    </FilterDrawer>}
  </section>;
}
