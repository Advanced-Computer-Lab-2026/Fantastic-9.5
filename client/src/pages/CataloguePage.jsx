import { useEffect, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { CatalogueCourseDetails } from '../components/CatalogueCourseDetails.jsx';
import { CourseForm } from '../components/CourseForm.jsx';
import { CourseImportPanel } from '../components/CourseImportPanel.jsx';
import { CourseSearchFilters } from '../components/CourseSearchFilters.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { CourseTable } from '../components/CourseTable.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { createCourseApi, deleteCourseApi, getCourseApi, getCoursesApi, importCoursesApi, updateCourseApi } from '../api/coursesApi.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useRecordById } from '../hooks/useRecordById.js';
import './AdminPages.css';

const TABS = [
  { id: 'search', label: 'Search courses' },
  { id: 'form', label: 'Add / edit course' },
  { id: 'import', label: 'Bulk import' },
];
const blank = { code: '', name: '', creditHours: '', type: 'core', major: 'CS', recommendedSemester: '1', offeringSeason: 'winter', prerequisites: '' };
const noFilters = { search: '', type: '', faculty: '', season: '' };
const PAGE_SIZE = 20;

// Catalogue sections: "search" (filters with the matching courses listed live below), "form" (add / edit one course) and "import" (CSV). The filters
// survive switching sections.
export function CataloguePage() {
  const { confirm, dialogProps } = useConfirm();
  const [view, setView] = useState('search');
  const [filters, setFilters] = useState(noFilters);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: { items: [], total: 0, pages: 0 }, error: '' });
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState('');
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // A course's details open at #catalogue/<id>; the search, filters and page stay as they were.
  const detail = useDetailRoute('catalogue');
  const showsTable = view === 'search';
  const query = { ...filters, page, limit: PAGE_SIZE };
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
  const { record: selected, loading: selectedLoading, error: selectedError } = useRecordById(
    detail.id, loaded.data.items.find((course) => course._id === detail.id), getCourseApi);

  function edit(course) {
    if (detail.id) detail.close();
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
    detail.open(course._id);
  }
  function reset() { setEditingId(''); setForm(blank); }
  function cancelEdit() { reset(); goTo('search'); }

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
      goTo('search', true);
    } catch (requestError) { setError(requestError.message); }
  }
  async function remove(course) {
    if (!(await confirm({ title: `Delete ${course.code}?`, message: `${course.name} will be removed from the catalogue. This cannot be undone.`, confirmLabel: 'Delete course', cancelLabel: 'Keep course', destructive: true }))) return;
    try {
      await deleteCourseApi(course._id);
      setReload((key) => key + 1);
      if (detail.id) detail.close();
      goTo('search');
      setNotice(`${course.code} deleted.`);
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
      goTo('search', true);
    } catch (requestError) { setError(requestError.message); } finally { setImporting(false); }
  }

  const shownError = error || (showsTable && !loading ? loaded.error : '');

  return (
    <div className="page admin-page"><Navbar /><main className="page-main admin-main">
      {detail.id ? <BackLink label="search results" onClick={detail.close} /> : <BackLink />}
      <PageHeader
        title={<>Course <span className="coral-text">catalogue</span></>} />
      {!detail.id && <SectionTabs label="Catalogue sections" tabs={TABS} active={view} onChange={goTo} />}
      {shownError && <p className="alert-error" role="alert">{shownError}</p>}
      {notice && <p className="alert-success" role="status">{notice}</p>}

      {view === 'search' && !detail.id && (
        <>
          <CourseSearchFilters filters={filters} onChange={updateFilter} total={loaded.data.total} loading={loading}
            onClear={() => { setFilters(noFilters); setPage(1); }} />
          <CourseTable title="Search results" result={loaded.data} loading={loading} page={page}
            failed={Boolean(loaded.error)} onRetry={() => setReload((key) => key + 1)}
            onPage={setPage} onOpen={open}
            emptyAction={<button type="button" className="btn-primary" onClick={() => { setFilters(noFilters); setPage(1); }}>Clear filters</button>} />
        </>
      )}
      {detail.id && (selected ? <CatalogueCourseDetails course={selected} onEdit={edit} onDelete={remove} />
        : selectedLoading ? <LoadingState label="Loading the course…" rows={4} />
          : <EmptyState title="Couldn't open this course"
            action={<button type="button" className="btn-primary" onClick={detail.close}>Back to search results</button>}>{selectedError}</EmptyState>)}
      {view === 'form' && !detail.id && (
        <CourseForm form={form} editing={Boolean(editingId)} onChange={setForm} onSubmit={submit} onCancel={cancelEdit} />
      )}
      {view === 'import' && !detail.id && <CourseImportPanel file={file} importing={importing} onFile={setFile} onImport={importFile} />}
      <ConfirmDialog {...dialogProps} />
    </main></div>
  );
}
