import { InstantSearch } from './InstantSearch.jsx';

// Search box and filters for the course catalogue. The page lists the matching courses right
// below, updating on every typed letter or filter change.
export function CourseSearchFilters({ filters, onChange, onClear, total, loading }) {
  return (
    <section className="card admin-form-card" aria-label="Search and filter courses">
      <h2>Search courses</h2>
      <div className="catalogue-filters catalogue-filters-card">
        <InstantSearch className="catalogue-search" label="Search code or name" placeholder="Code or name, e.g. CSEN 503"
          value={filters.search} onChange={(value) => onChange('search', value)}
          summary={loading ? 'Searching…' : `${total} ${total === 1 ? 'course matches' : 'courses match'}`} />
        <select className="form-input" aria-label="Course type" value={filters.type} onChange={(e) => onChange('type', e.target.value)}>
          <option value="">All types</option>
          <option>core</option>
          <option>elective</option>
          <option>huma</option>
        </select>
        <select className="form-input" aria-label="Major" value={filters.faculty} onChange={(e) => onChange('faculty', e.target.value)}>
          <option value="">All majors</option>
          <option>CS</option>
          <option>DMET</option>
        </select>
        <select className="form-input" aria-label="Offering season" value={filters.season} onChange={(e) => onChange('season', e.target.value)}>
          <option value="">All seasons</option>
          <option>winter</option>
          <option>spring</option>
          <option>summer</option>
        </select>
      </div>
      <div className="admin-form-actions">
        <button type="button" className="btn-ghost" onClick={onClear}>Clear filters</button>
      </div>
    </section>
  );
}
