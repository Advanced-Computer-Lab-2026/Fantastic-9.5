import { useEffect, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { CatalogueCourseDetails } from '../components/CatalogueCourseDetails.jsx';
import { CourseForm } from '../components/CourseForm.jsx';
import { CourseImportPanel } from '../components/CourseImportPanel.jsx';
import { CourseSearchFilters } from '../components/CourseSearchFilters.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { CourseTable } from '../components/CourseTable.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { createCourseApi, deleteCourseApi, getCoursesApi, importCoursesApi, updateCourseApi } from '../api/coursesApi.js';
import { useConfirm } from '../hooks/useConfirm.js';
import './AdminPages.css';

const TABS = [
  { id: 'search', label: 'Search courses' },
  { id: 'all', label: 'All courses' },
  { id: 'form', label: 'Add / edit course' },
  { id: 'import', label: 'Bulk import' },
];
const blank = { code: '', name: '', creditHours: '', type: 'core', major: 'CS', recommendedSemester: '1', offeringSeason: 'winter', prerequisites: '' };
const noFilters = { search: '', type: '', faculty: '', season: '' };
const PAGE_SIZE = 20;

// Catalogue sections: "search" (filters with the matching courses listed live below), "all" (every
// course, with its own search box), "form" (add / edit one course) and "import" (CSV). The filters
// survive switching sections.
export function CataloguePage() {
  const { confirm, dialogProps } = useConfirm();
  const [view, setView] = useState('search');
  const [filters, setFilters] = useState(noFilters);
  const [allSearch, setAllSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: { items: [], total: 0, pages: 0 }, error: '' });
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailsOrigin, setDetailsOrigin] = useState('all');
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const showsTable = view === 'search' || view === 'all';
  const query = { ...(view === 'all' ? { ...noFilters, search: allSearch } : filters), page, limit: PAGE_SIZE };
  const queryKey = JSON.stringify({ query, reload });
  const loading = showsTable && loaded.key !== queryKey;

  useEffect(() => {
    if (!showsTable) return undefined;
    const controller = { cancelled: false };
    getCoursesApi(JSON.parse(queryKey).query)
      .then((data) => { if (!controller.cancelled) setLoaded({ key: queryKey, data, error: '' }); })
      .catch((requestError) => {
        if (!controller.cancelled) setLoaded({ key: queryKey, data: { items: [], total: 0, pages: 0 }, error: requestError.message });
      });
    return () => { controller.cancelled = true; };
  }, [showsTable, queryKey]);

  function goTo(next, preserveNotice = false) {
    setView(next);
    setPage(1);
    setError('');
    if (!preserveNotice) setNotice('');
  }
  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }
  function edit(course) {
    const curriculum = course.curriculum?.[0] || {};
    setEditingId(course._id);
    setForm({
      code: course.code, name: course.name, creditHours: course.creditHours, type: course.type,
      major: curriculum.major || 'CS', recommendedSemester: curriculum.semester || 1,
      offeringSeason: course.offeringSeasons?.[0] || 'winter',
      prerequisites: course.prerequisites?.map((item) => item.code).join(', ') || '',
    });
    goTo('form');
  }
  function open(course) {
    setSelected(course);
    setDetailsOrigin(view);
    goTo('details');
  }
  function reset() { setEditingId(''); setForm(blank); }
  function cancelEdit() { reset(); goTo('all'); }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const body = {
      ...form,
      creditHours: Number(form.creditHours),
      recommendedSemester: Number(form.recommendedSemester),
      prerequisites: form.prerequisites.split(',').map((item) => item.trim()).filter(Boolean),
    };
    try {
      if (editingId) await updateCourseApi(editingId, body); else await createCourseApi(body);
      setNotice(editingId ? 'Course updated.' : 'Course created.');
      reset();
      setReload((key) => key + 1);
      goTo('all', true);
    } catch (requestError) { setError(requestError.message); }
  }
  async function remove(course) {
    if (!(await confirm({ title: `Delete ${course.code}?`, message: `${course.name} will be removed from the catalogue. This cannot be undone.`, confirmLabel: 'Delete course', cancelLabel: 'Keep course', destructive: true }))) return;
    try {
      await deleteCourseApi(course._id);
      setNotice('Course deleted.');
      setReload((key) => key + 1);
    } catch (requestError) { setError(requestError.message); }
  }
  async function importFile() {
    if (!file) return;
    setImporting(true);
    setError('');
    setNotice('');
    try {
      const data = await importCoursesApi(file);
      setNotice(`${data.rows} course rows imported successfully.`);
      setFile(null);
      setReload((key) => key + 1);
      goTo('all', true);
    } catch (requestError) { setError(requestError.message); } finally { setImporting(false); }
  }

  const shownError = error || (showsTable && !loading ? loaded.error : '');

  return (
    <div className="page admin-page"><Navbar /><main className="page-main admin-main">
      <BackLink href="#home" />
      <PageHeader badge={<span className="badge badge-mint">Administrator</span>}
        title={<>Course <span className="coral-text">catalogue</span></>}
        subtitle="Manage the catalogue used by course offerings and schedules." />
      <SectionTabs label="Catalogue sections" tabs={TABS} active={view === 'details' ? detailsOrigin : view} onChange={goTo} />
      {shownError && <p className="alert-error" role="alert">{shownError}</p>}
      {notice && <p className="alert-success" role="status">{notice}</p>}

      {view === 'search' && (
        <>
          <CourseSearchFilters filters={filters} onChange={updateFilter} total={loaded.data.total} loading={loading}
            onClear={() => { setFilters(noFilters); setPage(1); }} />
          <CourseTable title="Search results" result={loaded.data} loading={loading} page={page}
            failed={Boolean(loaded.error)} onRetry={() => setReload((key) => key + 1)}
            onPage={setPage} onOpen={open} onEdit={edit} onDelete={remove}
            emptyAction={<button type="button" className="btn-primary" onClick={() => { setFilters(noFilters); setPage(1); }}>Clear filters</button>} />
        </>
      )}
      {view === 'all' && (
        <>
          <section className="card instant-search-card" aria-label="Search all courses">
            <InstantSearch label="Search courses" placeholder="Code or name, e.g. CSEN 503" value={allSearch}
              onChange={(value) => { setAllSearch(value); setPage(1); }}
              summary={loading ? 'Searching…' : `${loaded.data.total} ${loaded.data.total === 1 ? 'course' : 'courses'}${allSearch.trim() ? ' match' : ''}`} />
          </section>
          <CourseTable title="All courses" result={loaded.data} loading={loading} page={page}
            failed={Boolean(loaded.error)} onRetry={() => setReload((key) => key + 1)}
            onPage={setPage} onOpen={open} onEdit={edit} onDelete={remove}
            emptyAction={<button type="button" className="btn-primary" onClick={() => goTo('form')}>Add a course</button>} />
        </>
      )}
      {view === 'details' && selected && (
        <CatalogueCourseDetails course={selected} backLabel={detailsOrigin === 'search' ? 'search results' : 'all courses'}
          onBack={() => goTo(detailsOrigin)} onEdit={edit} />
      )}
      {view === 'form' && (
        <CourseForm form={form} editing={Boolean(editingId)} onChange={setForm} onSubmit={submit} onCancel={cancelEdit} />
      )}
      {view === 'import' && <CourseImportPanel file={file} importing={importing} onFile={setFile} onImport={importFile} />}
      <ConfirmDialog {...dialogProps} />
    </main></div>
  );
}
