import { useEffect, useMemo, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { FilterBar } from '../components/FilterBar.jsx';
import { Icon } from '../components/Icon.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useTemplateDirectory } from '../hooks/useTemplateDirectory.js';
import { capitalize } from '../utils/scheduleFormat.js';
import './ScheduleTemplatePage.css';

const PAGE_SIZE = 15;
const VIEW_KEY = 'template-directory-view';
// Search, status and page survive opening a template and coming Back (the list is its own route).
function savedView() {
  try { return { search: '', status: '', page: 1, ...JSON.parse(window.sessionStorage.getItem(VIEW_KEY)) }; }
  catch { return { search: '', status: '', page: 1 }; }
}
const STATUS_OPTIONS = [{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }];
const termLabel = (term) => (term ? `${capitalize(term.season)} ${term.academicYear}` : 'Unavailable term');
const groupLabel = (template) => `${template.major} · Semester ${template.semester} · Group ${template.groupNumber}`;
const updatedLabel = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// #28/#29: every study-group template in one browsing list. Term, major and semester are filtered on the
// server; the search box (any part of "CS · Semester 3 · Group 2") and status narrow the loaded list.
// Selecting a row opens it for editing; "New template" opens the builder.
export function ScheduleTemplateDirectoryPage({ onBack }) {
  const { filters, options, templates, loading, error, setFilter, clearFilters, refresh } = useTemplateDirectory(false);
  const [search, setSearch] = useState(() => savedView().search);
  const [status, setStatus] = useState(() => savedView().status);
  const [page, setPage] = useState(() => savedView().page);
  const detail = useDetailRoute('templates');
  useEffect(() => {
    try { window.sessionStorage.setItem(VIEW_KEY, JSON.stringify({ search, status, page })); } catch { /* best effort */ }
  }, [search, status, page]);

  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return templates
      .filter((template) => !status || (status === 'published') === template.isPublished)
      .filter((template) => {
        const text = `${groupLabel(template)} ${termLabel(template.term)} sem ${template.semester} g${template.groupNumber}`.toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .sort((a, b) => a.major.localeCompare(b.major) || a.semester - b.semester || a.groupNumber - b.groupNumber);
  }, [templates, search, status]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const filtered = Boolean(search.trim() || status || filters.term || filters.major || filters.semester);

  const resetPage = (fn) => (value) => { setPage(1); fn(value); };
  function clearAll() { setSearch(''); setStatus(''); setPage(1); clearFilters(); }
  const open = (id) => detail.open(id);

  const defs = [
    { key: 'term', label: 'Term', allLabel: 'Any term', value: filters.term, onChange: resetPage((value) => setFilter('term', value)),
      options: options.terms.map((term) => ({ value: term._id, label: termLabel(term) })) },
    { key: 'major', label: 'Major', allLabel: 'Any major', value: filters.major, onChange: resetPage((value) => setFilter('major', value)),
      options: options.majors.map((major) => ({ value: major, label: major })) },
    { key: 'semester', label: 'Semester', allLabel: 'Any semester', value: filters.semester, onChange: resetPage((value) => setFilter('semester', value)),
      options: options.semesters.map((semester) => ({ value: String(semester), label: `Semester ${semester}` })) },
    { key: 'status', label: 'Status', allLabel: 'Any status', value: status, onChange: resetPage(setStatus), options: STATUS_OPTIONS },
  ];

  return <div className="page template-page"><Navbar /><main className="page-main template-main">
    <BackLink onClick={onBack} />
    <PageHeader title={<>Schedule <span className="coral-text">templates</span></>} />

    <FilterBar label="Search and filter templates" filters={defs} onClearAll={clearAll}
      summary={loading ? 'Loading templates…' : `${shown.length} ${shown.length === 1 ? 'template' : 'templates'}`}
      search={{ value: search, onChange: resetPage(setSearch), label: 'Search templates', placeholder: 'Search, e.g. CS 3 group 2' }}
      actions={<>
        <IconButton icon="refresh" label="Refresh templates" busy={loading} onClick={refresh} />
        <a className="btn-primary" href="#templates/new"><Icon name="plus" size={18} />New template</a>
      </>} />

    {loading && !templates.length ? <LoadingState label="Loading templates…" rows={5} />
      : error ? <EmptyState title="Couldn't load the templates"
        action={<button type="button" className="btn-primary" onClick={refresh}>Try again</button>}>{error}</EmptyState>
      : !shown.length ? (filtered
        ? <EmptyState title="No templates match" action={<button type="button" className="btn-ghost" onClick={clearAll}>Clear all filters</button>}>
          Try another search or widen the filters.</EmptyState>
        : <EmptyState title="No templates yet" action={<a className="btn-primary" href="#templates/new">Create the first template</a>}>
          A template sets the courses and lecture, tutorial and lab groups for one study group.</EmptyState>)
      : <section className="card template-results" aria-label="Schedule templates" aria-busy={loading}>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead><tr><th>Study group</th><th>Term</th><th>Courses</th><th>Status</th><th>Last updated</th><th aria-hidden="true" /></tr></thead>
            <tbody>
              {rows.map((template) => <tr key={template._id} className="clickable-row" onClick={() => open(template._id)}>
                <td data-label="Study group">
                  <a className="link-button template-row-link" href={`#templates/${template._id}`} onClick={(event) => event.stopPropagation()}>
                    {groupLabel(template)}
                  </a>
                </td>
                <td data-label="Term">{termLabel(template.term)}</td>
                <td data-label="Courses">{template.courseCount}</td>
                <td data-label="Status"><span className={`badge ${template.isPublished ? 'badge-mint' : 'badge-butter'}`}>
                  {template.isPublished ? 'Published' : 'Draft'}</span></td>
                <td data-label="Last updated">{updatedLabel(template.updatedAt)}</td>
                <td className="template-row-chevron" aria-hidden="true"><Icon name="chevronRight" size={18} /></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {pages > 1 && <nav className="pagination" aria-label="Template pages">
          <button type="button" className="btn-ghost" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</button>
          <span>Page {current} of {pages}</span>
          <button type="button" className="btn-ghost" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</button>
        </nav>}
      </section>}
  </main></div>;
}
