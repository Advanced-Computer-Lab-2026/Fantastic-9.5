import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { SelectableList } from '../components/SelectableList.jsx';
import { useTemplateDirectory } from '../hooks/useTemplateDirectory.js';
import './ScheduleTemplatePage.css';

export function ScheduleTemplateDirectoryPage({ onBack, onCreate, onEdit }) {
  const { filters, options, templates, loading, error, setFilter, clearFilters, refresh } = useTemplateDirectory();
  return <div className="template-page"><Navbar /><main className="template-main">
    <BackLink label="student directory" onClick={onBack} />
    <header className="template-header">
      <span className="badge badge-cloud">Normal students · Coordinator</span>
      <h1>Schedule <span className="coral-text">templates</span></h1>
      <p>Find a study group to review and update its standard schedule.</p>
    </header>
    <section className="card template-details" aria-label="Search and filter templates">
      <div className="template-details-grid">
        <label className="form-group"><span className="form-label">Academic term</span>
          <select className="form-input" value={filters.term} onChange={(event) => setFilter('term', event.target.value)}>
            <option value="">All terms</option>
            {options.terms.map((term) => <option key={term._id} value={term._id}>{term.season} {term.academicYear}</option>)}
          </select>
        </label>
        <label className="form-group"><span className="form-label">Major</span>
          <select className="form-input" value={filters.major} onChange={(event) => setFilter('major', event.target.value)}>
            <option value="">All majors</option>
            {options.majors.map((major) => <option key={major} value={major}>{major}</option>)}
          </select>
        </label>
        <label className="form-group"><span className="form-label">Semester</span>
          <select className="form-input" value={filters.semester} onChange={(event) => setFilter('semester', event.target.value)}>
            <option value="">All semesters</option>
            {options.semesters.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
          </select>
        </label>
        <label className="form-group"><span className="form-label">Find study group number</span>
          <input className="form-input" type="number" min="1" step="1" placeholder="All groups" value={filters.groupNumber}
            onChange={(event) => setFilter('groupNumber', event.target.value)} />
        </label>
      </div>
      <div className="template-directory-actions">
        <button type="button" className="btn-ghost" onClick={clearFilters}>Clear filters</button>
        <button type="button" className="btn-quick" disabled={loading} onClick={refresh}>Refresh</button>
      </div>
    </section>
    <section className="card template-details" aria-label="Schedule template results" aria-busy={loading}>
      <div className="template-section-heading"><h2>Study groups</h2>
        <button className="btn-primary" type="button" onClick={onCreate}>Create schedule template</button>
      </div>
      <SelectableList items={templates} loading={loading} error={error}
        emptyMessage="No templates match these filters. Clear the filters or create a template."
        onRetry={refresh} onSelect={onEdit} renderItem={(template) => <>
          <span className="template-list-summary"><strong>{template.major} · Semester {template.semester} · Group {template.groupNumber}</strong>
            <span>{template.term ? `${template.term.season} ${template.term.academicYear}` : 'Unavailable term'} · {template.courseCount} {template.courseCount === 1 ? 'course' : 'courses'}</span>
            <span>Updated {new Date(template.updatedAt).toLocaleString()}</span>
          </span>
          <span className={`badge ${template.isPublished ? 'badge-mint' : 'badge-butter'}`}>{template.isPublished ? 'Published' : 'Draft'}</span>
          <span>Review & edit →</span>
        </>} />
    </section>
  </main></div>;
}
