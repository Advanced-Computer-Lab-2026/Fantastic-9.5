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
  { id: 'form', label: 'Add course' },
  { id: 'import', label: 'Bulk import' },
];
const blank = { code: '', name: '', creditHours: '', type: 'core', major: 'CS', recommendedSemester: '1', offeringSeason: 'winter', prerequisites: '' };
const noFilters = { search: '', type: '', faculty: '', season: '' };
const PAGE_SIZE = 20;

// Catalogue sections: "search" (filters with the matching courses listed live below), "form" (add a course) and "import" (CSV). The filters
// survive switching sections. A course is edited from its own details page, as a term is, so adding and editing never share a form.
export function CataloguePage() {
  const { confirm, dialogProps } = useConfirm();
  const [view, setView] = useState('search');
  const [filters, setFilters] = useState(noFilters);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: { items: [], total: 0, pages: 0 }, error: '' });
  // Add and edit keep separate state, so opening a course to edit never leaks into "Add course".
  const [createForm, setCreateForm] = useState(blank);
  const [editForm, setEditForm] = useState(blank);
  const [editingId, setEditingId] = useState(''); // the course whose details are being edited
  const [updated, setUpdated] = useState(null); // the course as saved by the last edit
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
  const { record: listed, loading: selectedLoading, error: selectedError } = useRecordById(
    detail.id, loaded.data.items.find((course) => course._id === detail.id), getCourseApi);
  // Right after an edit the list may still hold the old row, so show the saved course.
  const selected = updated?._id === detail.id ? updated : listed;
  const editing = Boolean(detail.id) && editingId === detail.id;

  // Editing happens on the course's details page; the tabs stay where they were.
  function edit(course) {
    const curriculum = course.curriculum?.[0] || {};
    setEditingId(course._id);
    setError('');
    setNotice('');
    setEditForm({
      code: course.code, name: course.name, creditHours: course.creditHours, type: course.type,
      major: curriculum.major || 'CS', recommendedSemester: curriculum.semester || 1,
      offeringSeason: course.offeringSeasons?.[0] || 'winter',
      prerequisites: course.prerequisites?.map((item) => item.code).join(', ') || '',
    });
  }
  function open(course) {
    setEditingId('');
    detail.open(course._id);
  }
  function closeDetail() {
    setEditingId('');
    detail.close();
  }
  function cancelEdit() { setEditingId(''); setError(''); }

  const bodyFrom = (form) => ({
    ...form,
    creditHours: Number(form.creditHours),
    recommendedSemester: Number(form.recommendedSemester),
    prerequisites: form.prerequisites.split(',').map((item) => item.trim()).filter(Boolean),
  });

  async function submitCreate(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await createCourseApi(bodyFrom(createForm));
      setNotice('Course created.');
      setCreateForm(blank);
      setReload((key) => key + 1);
      goTo('search', true);
    } catch (requestError) { setError(requestError.message); }
  }
  // Saving keeps you on the course, now showing its updated details.
  async function submitEdit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await updateCourseApi(editingId, bodyFrom(editForm));
      setUpdated(await getCourseApi(editingId));
      setEditingId('');
      setReload((key) => key + 1);
      setNotice('Course updated.');
    } catch (requestError) { setError(requestError.message); }
  }
  async function remove(course) {
    if (!(await confirm({ title: `Delete ${course.code}?`, message: `${course.name} will be removed from the catalogue. This cannot be undone.`, confirmLabel: 'Delete course', cancelLabel: 'Keep course', destructive: true }))) return;
    try {
      await deleteCourseApi(course._id);
      setReload((key) => key + 1);
      if (detail.id) closeDetail();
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
      {detail.id ? <BackLink label="search results" onClick={closeDetail} /> : <BackLink />}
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
      {detail.id && editing && <CourseForm key={detail.id} title={`Edit ${selected?.code ?? 'course'}`} form={editForm} editing
        onChange={setEditForm} onSubmit={submitEdit} onCancel={cancelEdit} />}
      {detail.id && !editing && (selected ? <CatalogueCourseDetails course={selected} onEdit={edit} onDelete={remove} />
        : selectedLoading ? <LoadingState label="Loading the course…" rows={4} />
          : <EmptyState title="Couldn't open this course"
            action={<button type="button" className="btn-primary" onClick={closeDetail}>Back to search results</button>}>{selectedError}</EmptyState>)}
      {view === 'form' && !detail.id && (
        <CourseForm form={createForm} onChange={setCreateForm} onSubmit={submitCreate} />
      )}
      {view === 'import' && !detail.id && <CourseImportPanel file={file} importing={importing} onFile={setFile} onImport={importFile} />}
      <ConfirmDialog {...dialogProps} />
    </main></div>
  );
}
