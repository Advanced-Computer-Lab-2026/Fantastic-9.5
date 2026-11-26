import { FilterBar } from './FilterBar.jsx';

// Search and filters shared by the staff request lists (slot changes, course removals): status, advisor,
// optional course and a submission date range, all applied by the server.
export function RequestListFilters({ filters, onChange, search, onSearch, options, statusLabels, label, searchPlaceholder, total, loading, onClear, actions }) {
  const setFilter = (name) => (value) => onChange({ ...filters, [name]: value });
  const summary = loading ? 'Loading requests…' : total == null ? '' : `${total} ${total === 1 ? 'request' : 'requests'}`;

  const defs = [
    { key: 'status', label: 'Status', allLabel: 'Any status', value: filters.status, onChange: setFilter('status'),
      options: Object.entries(statusLabels).map(([value, text]) => ({ value, label: text })) },
    { key: 'advisor', label: 'Advisor', allLabel: 'Any advisor', value: filters.advisor, onChange: setFilter('advisor'), searchable: true,
      options: (options?.advisors ?? []).map((advisor) => ({ value: advisor.id, label: advisor.fullName, description: advisor.email })) },
    ...('course' in filters ? [{ key: 'course', label: 'Course', allLabel: 'Any course', value: filters.course, onChange: setFilter('course'), searchable: true,
      options: (options?.courses ?? []).map((item) => ({ value: item.id, label: item.code, description: item.name })) }] : []),
    { key: 'submitted', label: 'Submitted', type: 'dateRange', from: filters.from, to: filters.to,
      onChange: ({ from, to }) => onChange({ ...filters, from, to }) },
  ];

  return <FilterBar label={label} summary={summary} onClearAll={onClear} actions={actions} filters={defs}
    search={{ value: search, onChange: onSearch, label: 'Search requests', placeholder: searchPlaceholder }} />;
}
