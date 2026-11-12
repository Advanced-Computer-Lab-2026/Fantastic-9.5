import { InstantSearch } from './InstantSearch.jsx';

function Filter({ label, value, onChange, allLabel, options }) {
  return (
    <label className="form-group">
      <span className="form-label">{label}</span>
      <select className="form-input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{allLabel}</option>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

// Search box and filters for the course catalogue. The page lists the matching courses right
// below, updating on every typed letter or filter change.
export function CourseSearchFilters({ filters, onChange, onClear, total, loading }) {
  const active = ['type', 'faculty', 'season'].filter((key) => filters[key]).length + (filters.search ? 1 : 0);
  return (
    <section className="catalogue-filters" aria-label="Search and filter courses">
      <InstantSearch label="Search code or name" placeholder="Code or name, e.g. CSEN 503"
        value={filters.search} onChange={(value) => onChange('search', value)}
        summary={loading ? 'Searching…' : `${total} ${total === 1 ? 'course matches' : 'courses match'}`} />
      <Filter label="Course type" value={filters.type} onChange={(value) => onChange('type', value)}
        allLabel="All types" options={['core', 'elective', 'huma']} />
      <Filter label="Major" value={filters.faculty} onChange={(value) => onChange('faculty', value)}
        allLabel="All majors" options={['CS', 'DMET']} />
      <Filter label="Offering season" value={filters.season} onChange={(value) => onChange('season', value)}
        allLabel="All seasons" options={['winter', 'spring', 'summer']} />
      <button type="button" className="btn-ghost catalogue-clear" onClick={onClear} disabled={active === 0}>
        Clear filters{active > 0 ? ` (${active})` : ''}
      </button>
    </section>
  );
}
