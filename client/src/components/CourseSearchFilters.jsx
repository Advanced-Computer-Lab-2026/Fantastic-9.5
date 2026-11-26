import { FilterBar } from './FilterBar.jsx';

const option = (value, label) => ({ value, label });

// Search box and filters for the course catalogue. The page lists the matching courses right
// below, updating on every typed letter or filter change.
export function CourseSearchFilters({ filters, onChange, onClear, total, loading, actions }) {
  const defs = [
    { key: 'type', label: 'Type', allLabel: 'Any type', value: filters.type, onChange: (value) => onChange('type', value),
      options: [option('core', 'Core'), option('elective', 'Elective'), option('huma', 'HUMA')] },
    { key: 'faculty', label: 'Major', allLabel: 'Any major', value: filters.faculty, onChange: (value) => onChange('faculty', value),
      options: [option('CS', 'CS'), option('DMET', 'DMET')] },
    { key: 'season', label: 'Season', allLabel: 'Any season', value: filters.season, onChange: (value) => onChange('season', value),
      options: [option('winter', 'Winter'), option('spring', 'Spring'), option('summer', 'Summer')] },
  ];
  return <FilterBar label="Search and filter courses" filters={defs} onClearAll={onClear} actions={actions}
    summary={loading ? 'Searching…' : `${total} ${total === 1 ? 'course' : 'courses'}`}
    search={{ value: filters.search, onChange: (value) => onChange('search', value), label: 'Search code or name', placeholder: 'Search by code or name, e.g. CSEN 503' }} />;
}
