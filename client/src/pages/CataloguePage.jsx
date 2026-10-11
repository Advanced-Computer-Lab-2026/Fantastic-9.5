import { BackLink } from '../components/BackLink.jsx';
import { useEffect, useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { createCourseApi, deleteCourseApi, getCoursesApi, importCoursesApi, updateCourseApi } from '../api/coursesApi.js';
import './AdminPages.css';

const blank = { code: '', name: '', creditHours: '', type: 'core', major: 'CS', recommendedSemester: '1', offeringSeason: 'winter', prerequisites: '' };

export function CataloguePage() {
  const [filters, setFilters] = useState({ search: '', type: '', faculty: '', season: '', page: 1, limit: 20 });
  const [result, setResult] = useState({ items: [], total: 0, pages: 0 });
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState('');
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    try { setResult(await getCoursesApi(filters)); setError(''); } catch (requestError) { setError(requestError.message); } finally { setLoading(false); }
  }
  useEffect(() => {
    getCoursesApi(filters)
      .then((data) => { setResult(data); setError(''); })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [filters]);
  function updateFilter(key, value) { setFilters((current) => ({ ...current, [key]: value, page: 1 })); }
  function edit(course) {
    const curriculum = course.curriculum?.[0] || {};
    setEditingId(course._id); setForm({ code: course.code, name: course.name, creditHours: course.creditHours, type: course.type, major: curriculum.major || 'CS', recommendedSemester: curriculum.semester || 1, offeringSeason: course.offeringSeasons?.[0] || 'winter', prerequisites: course.prerequisites?.map((item) => item.code).join(', ') || '' });
  }
  function reset() { setEditingId(''); setForm(blank); }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    const body = { ...form, creditHours: Number(form.creditHours), recommendedSemester: Number(form.recommendedSemester), prerequisites: form.prerequisites.split(',').map((item) => item.trim()).filter(Boolean) };
    try { if (editingId) await updateCourseApi(editingId, body); else await createCourseApi(body); setNotice(editingId ? 'Course updated.' : 'Course created.'); reset(); await load(); } catch (requestError) { setError(requestError.message); }
  }
  async function remove(course) {
    if (!window.confirm(`Delete ${course.code}? This cannot be undone.`)) return;
    try { await deleteCourseApi(course._id); setNotice('Course deleted.'); await load(); } catch (requestError) { setError(requestError.message); }
  }
  async function importFile() {
    if (!file) return; setImporting(true); setError(''); setNotice('');
    try { const data = await importCoursesApi(file); setNotice(`${data.rows} course rows imported successfully.`); setFile(null); await load(); } catch (requestError) { setError(requestError.message); } finally { setImporting(false); }
  }
  return <div className="admin-page"><Navbar /><main className="admin-main">
    <BackLink href="#home" />
    <div className="admin-heading"><div><span className="badge badge-mint">Administrator</span><h1>Course <span className="coral-text">catalogue</span></h1><p>Manage the catalogue used by course offerings and schedules.</p></div></div>
    {error && <p className="alert-error" role="alert">{error}</p>}{notice && <p className="alert-success" role="status">{notice}</p>}
    <section className="card admin-form-card"><h2>{editingId ? 'Edit course' : 'Add course'}</h2><form onSubmit={submit} className="admin-form">
      {[['code', 'Course code'], ['name', 'Course name'], ['creditHours', 'Credit hours'], ['recommendedSemester', 'Recommended semester'], ['prerequisites', 'Prerequisites (course codes, comma separated)']].map(([key, label]) => <label className="form-group" key={key}><span className="form-label">{label}</span><input className="form-input" required={key !== 'prerequisites'} type={['creditHours', 'recommendedSemester'].includes(key) ? 'number' : 'text'} min={key === 'creditHours' || key === 'recommendedSemester' ? 1 : undefined} max={key === 'creditHours' ? 8 : key === 'recommendedSemester' ? 10 : undefined} step={key === 'creditHours' || key === 'recommendedSemester' ? 1 : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
      <label className="form-group"><span className="form-label">Course type</span><select className="form-input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option>core</option><option>elective</option><option>huma</option></select></label>
      <label className="form-group"><span className="form-label">Faculty / major</span><select className="form-input" value={form.major} onChange={(e) => setForm({ ...form, major: e.target.value })}><option>CS</option><option>DMET</option></select></label>
      <label className="form-group"><span className="form-label">Offering season</span><select className="form-input" value={form.offeringSeason} onChange={(e) => setForm({ ...form, offeringSeason: e.target.value })}><option>winter</option><option>spring</option><option>summer</option></select></label>
      <div className="admin-form-actions"><button className="btn-primary">{editingId ? 'Save changes' : 'Add course'}</button>{editingId && <button type="button" className="btn-ghost" onClick={reset}>Cancel</button>}</div>
    </form></section>
    <section className="card admin-form-card"><h2>Bulk CSV import</h2><p className="admin-help">Required columns: code, name, creditHours, type, faculty, recommendedSemester, offeringSeason, prerequisites. The server validates every row before importing any records.</p><div className="import-row"><input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] || null)} /><button type="button" className="btn-primary" disabled={!file || importing} onClick={importFile}>{importing ? 'Validating...' : 'Validate & import'}</button></div></section>
    <section className="card admin-table-card"><div className="admin-section-heading"><h2>Catalogue</h2><span className="directory-count">{result.total} courses</span></div><div className="catalogue-filters"><input className="form-input" placeholder="Search code or name" value={filters.search} onChange={(e) => updateFilter('search', e.target.value)} /><select className="form-input" value={filters.type} onChange={(e) => updateFilter('type', e.target.value)}><option value="">All types</option><option>core</option><option>elective</option><option>huma</option></select><select className="form-input" value={filters.faculty} onChange={(e) => updateFilter('faculty', e.target.value)}><option value="">All majors</option><option>CS</option><option>DMET</option></select><select className="form-input" value={filters.season} onChange={(e) => updateFilter('season', e.target.value)}><option value="">All seasons</option><option>winter</option><option>spring</option><option>summer</option></select></div>
      {loading ? <p className="admin-state">Loading catalogue...</p> : result.items.length === 0 ? <p className="admin-state">No courses match the current filters.</p> : <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Major / semester</th><th>Seasons</th><th /></tr></thead><tbody>{result.items.map((course) => <tr key={course._id}><td><strong>{course.code}</strong></td><td>{course.name}<br /><small>{course.creditHours} credit hours</small></td><td><span className="badge badge-cloud">{course.type}</span></td><td>{course.curriculum?.map((item) => `${item.major} · ${item.semester}`).join(', ')}</td><td>{course.offeringSeasons?.join(', ')}</td><td><button type="button" className="btn-ghost table-action" onClick={() => edit(course)}>Edit</button><button type="button" className="btn-danger" onClick={() => remove(course)}>Delete</button></td></tr>)}</tbody></table></div>}
      {result.pages > 1 && <div className="pagination"><button className="btn-ghost" disabled={filters.page <= 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button><span>Page {filters.page} of {result.pages}</span><button className="btn-ghost" disabled={filters.page >= result.pages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button></div>}
    </section>
  </main></div>;
}
