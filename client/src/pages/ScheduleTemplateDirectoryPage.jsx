import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ScheduleTemplateEditor } from '../components/ScheduleTemplateEditor.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { SelectableList } from '../components/SelectableList.jsx';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { useTemplateDirectory } from '../hooks/useTemplateDirectory.js';
import { searchSummary } from '../utils/search.js';
import './ScheduleTemplatePage.css';

const TEMPLATE_NOUN = { singular: 'template', plural: 'templates' };
const templateFields = (template) => [
  template.major, `semester ${template.semester}`, `group ${template.groupNumber}`,
  template.term ? `${template.term.season} ${template.term.academicYear}` : '',
  template.isPublished ? 'published' : 'draft',
];

const TABS = [
  { id: 'search', label: 'Search templates' },
  { id: 'all', label: 'All templates' },
  { id: 'create', label: 'Create template' },
];

// Sections: "search" (filters with the matching study groups listed live), "all" (every template,
// with its own search box) and "create" (new template).
// The create editor stays mounted once opened so a half-built template survives switching tabs.
export function ScheduleTemplateDirectoryPage({ onBack, onEdit }) {
  const [view, setView] = useState('search');
  const [createOpened, setCreateOpened] = useState(false);
  const { filters, options, templates, loading, error, setFilter, clearFilters, refresh } = useTemplateDirectory(view === 'all');

  function goTo(next) {
    if (view === 'create' && next !== 'create') refresh(); // a template may have just been created
    if (next === 'create') setCreateOpened(true);
    setView(next);
  }

  const showsList = view === 'search' || view === 'all';
  const { query, setQuery, results } = useInstantSearch(templates, templateFields);
  const listedTemplates = view === 'all' ? results : templates;

  return <div className="page template-page"><Navbar /><main className="page-main template-main">
    <BackLink label="student directory" onClick={onBack} />
    <PageHeader badge={<span className="badge badge-cloud">Normal students · Coordinator</span>}
      title={<>Schedule <span className="coral-text">templates</span></>}
      subtitle="Find a study group to review and update its standard schedule, or create a new template." />
    <SectionTabs label="Schedule template sections" tabs={TABS} active={view} onChange={goTo} />

    {view === 'search' && <section className="card template-details" aria-label="Search and filter templates">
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
      </div>
    </section>}

    {view === 'all' && <section className="card instant-search-card" aria-label="Search all templates">
      <InstantSearch label="Search templates" placeholder="Major, semester, group, term, or published / draft"
        value={query} onChange={setQuery}
        summary={loading ? 'Loading templates…' : searchSummary(query, results.length, templates.length, TEMPLATE_NOUN)} />
    </section>}

    {showsList && <section className="card template-details" aria-label="Schedule template results" aria-busy={loading}>
      <div className="template-section-heading"><h2>{view === 'all' ? 'All study groups' : 'Study groups'}</h2>
        <button className="btn-quick" type="button" disabled={loading} onClick={refresh}>Refresh</button>
      </div>
      <SelectableList items={listedTemplates} loading={loading} error={error}
        emptyMessage={view === 'all' ? (query.trim() ? 'No templates match your search.' : 'No templates yet. Create one from the “Create template” tab.')
          : 'No templates match these filters. Go back to search or create a template.'}
        onRetry={refresh} onSelect={onEdit} renderItem={(template) => <>
          <span className="template-list-summary"><strong>{template.major} · Semester {template.semester} · Group {template.groupNumber}</strong>
            <span>{template.term ? `${template.term.season} ${template.term.academicYear}` : 'Unavailable term'} · {template.courseCount} {template.courseCount === 1 ? 'course' : 'courses'}</span>
            <span>Updated {new Date(template.updatedAt).toLocaleString()}</span>
          </span>
          <span className={`badge ${template.isPublished ? 'badge-mint' : 'badge-butter'}`}>{template.isPublished ? 'Published' : 'Draft'}</span>
          <span>Review & edit →</span>
        </>} />
    </section>}

    {createOpened && <div hidden={view !== 'create'}><ScheduleTemplateEditor /></div>}
  </main></div>;
}
