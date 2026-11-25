import { useState } from 'react';
import { FilterChips } from './FilterChips.jsx';
import { FilterDrawer } from './FilterDrawer.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import './StudentSearchFilters.css';

function FilterSelect({ def, value, onChange }) {
  return <label className="form-group">
    <span className="form-label">{def.label}</span>
    <select className="form-input" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">All</option>
      {def.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

export function DirectoryFilters({ label, searchLabel, placeholder, defs, filters, setFilter, clearFilters, summary, resultCount }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const active = defs.filter((def) => filters[def.key]);
  const chips = active.map((def) => ({
    key: def.key,
    label: `${def.label}: ${def.options.find((option) => option.value === filters[def.key])?.label ?? filters[def.key]}`,
    onRemove: () => setFilter(def.key, ''),
  }));
  if (filters.search) chips.unshift({ key: 'search', label: `Search: ${filters.search}`, onRemove: () => setFilter('search', '') });

  return <section className="student-filters" aria-label={label}>
    <div className="student-filter-bar">
      <InstantSearch className="student-filter-search" label={searchLabel} placeholder={placeholder}
        value={filters.search} onChange={(value) => setFilter('search', value)} />
      {defs.filter((def) => def.frequent).map((def) => (
        <div className="student-filter-inline" key={def.key}>
          <FilterSelect def={def} value={filters[def.key]} onChange={(value) => setFilter(def.key, value)} />
        </div>
      ))}
      <button type="button" className="btn-ghost student-filter-open" onClick={() => setDrawerOpen(true)} aria-haspopup="dialog">
        All filters{active.length ? ` (${active.length})` : ''}
      </button>
    </div>
    <FilterChips chips={chips} summary={summary} onClear={clearFilters} />
    <FilterDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} onClear={clearFilters}
      activeCount={chips.length} resultLabel={resultCount == null ? 'Show results' : `Show ${resultCount} ${resultCount === 1 ? 'result' : 'results'}`}>
      {defs.map((def) => (
        <FilterSelect key={def.key} def={def} value={filters[def.key]} onChange={(value) => setFilter(def.key, value)} />
      ))}
    </FilterDrawer>
  </section>;
}
