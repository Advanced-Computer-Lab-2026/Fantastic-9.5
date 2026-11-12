// Search box and filters for the course catalogue; "Show" opens the results table.
export function CourseSearchFilters({ filters, onChange, onClear, onShow }) {
  return (
    <section className="card admin-form-card" aria-label="Search and filter courses">
      <h2>Search courses</h2>
      <div className="catalogue-filters catalogue-filters-card">
        <input className="form-input" type="search" placeholder="Search code or name" aria-label="Search code or name"
          value={filters.search} onChange={(e) => onChange('search', e.target.value)} />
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
        <button type="button" className="btn-primary" onClick={onShow}>Show</button>
      </div>
    </section>
  );
}
