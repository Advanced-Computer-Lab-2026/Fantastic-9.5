import { FilterBar } from './FilterBar.jsx';

// Search plus a set of single-choice filters (`defs`: { key, label, options, frequent? }). `frequent`
// filters sit in the toolbar as pills; the rest open from "More filters" (nothing is hidden, only
// disclosed progressively). `actions` sit at the right of the toolbar.
export function DirectoryFilters({ label, searchLabel, placeholder, defs, filters, setFilter, clearFilters, summary, actions }) {
  const bar = defs.map((def) => ({
    key: def.key, label: def.label, inline: def.frequent, options: def.options, value: filters[def.key] ?? '',
    allLabel: `Any ${def.label.toLowerCase()}`, onChange: (value) => setFilter(def.key, value),
    searchable: def.options.length >= 9 || undefined,
  }));
  return <FilterBar label={label} summary={summary} onClearAll={clearFilters} actions={actions} filters={bar}
    search={{ value: filters.search ?? '', onChange: (value) => setFilter('search', value), label: searchLabel, placeholder }} />;
}
