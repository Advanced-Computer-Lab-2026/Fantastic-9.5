import { BackLink } from '../components/BackLink.jsx';
import { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { createTermApi, getTermsApi, updateTermApi } from '../api/termsApi.js';
import './AdminPages.css';

const emptyTerm = { academicYear: '', season: 'winter', termStartDate: '', termEndDate: '', teachingStartDate: '', teachingEndDate: '', advisingDeadline: '', swapDeadline: '' };
const dateFields = [['termStartDate', 'Term start'], ['termEndDate', 'Term end'], ['teachingStartDate', 'Teaching start'], ['teachingEndDate', 'Teaching end'], ['advisingDeadline', 'Advising deadline'], ['swapDeadline', 'Whole-schedule swap deadline']];
const dateLabels = Object.fromEntries(dateFields);
const dateGroups = [['Term dates', ['termStartDate', 'termEndDate']], ['Teaching dates', ['teachingStartDate', 'teachingEndDate']], ['Deadlines', ['advisingDeadline', 'swapDeadline']]];

const TABS = [{ id: 'list', label: 'All terms' }, { id: 'form', label: 'Create / edit term' }];

function dateValue(value) { return value ? new Date(value).toISOString().slice(0, 10) : ''; }

export function TermsPage() {
  const [terms, setTerms] = useState([]);
  const [form, setForm] = useState(emptyTerm);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('list');

  async function load() {
    setLoading(true);
    try { setTerms(await getTermsApi()); setError(''); } catch (requestError) { setError(requestError.message); } finally { setLoading(false); }
  }
  useEffect(() => {
    getTermsApi()
      .then((data) => { setTerms(data); setError(''); })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  function editTerm(term) {
    setEditingId(term._id);
    setForm({ academicYear: term.academicYear, season: term.season, ...Object.fromEntries(dateFields.map(([field]) => [field, dateValue(term[field])])) });
    setNotice('');
    setTab('form');
  }
  function reset() { setEditingId(''); setForm(emptyTerm); }
  function cancel() { reset(); setTab('list'); }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      if (editingId) await updateTermApi(editingId, form); else await createTermApi(form);
      setNotice(editingId ? 'Academic term updated.' : 'Academic term created.');
      reset(); setTab('list'); await load();
    } catch (requestError) { setError(requestError.message); } finally { setSaving(false); }
  }

  return <div className="page admin-page"><Navbar /><main className="page-main admin-main">
    <BackLink href="#home" />
    <PageHeader badge={<span className="badge badge-mint">Administrator</span>} title={<>Terms <span className="coral-text">&amp; seasons</span></>} subtitle="Define the dates that control registration, advising and schedule swaps." />
    <SectionTabs label="Term sections" tabs={TABS} active={tab} onChange={setTab} />
    {error && <p className="alert-error" role="alert">{error}</p>}{notice && <p className="alert-success" role="status">{notice}</p>}
    {tab === 'form' && <section className="card admin-form-card"><h2>{editingId ? 'Edit academic term' : 'Create academic term'}</h2>
      <form onSubmit={submit}>
        <fieldset className="form-section"><legend>Term</legend>
          <div className="form-grid">
            <label className="form-group"><span className="form-label">Academic year</span><input className="form-input" placeholder="2026/2027" required value={form.academicYear} onChange={(e) => setForm({ ...form, academicYear: e.target.value })} /><span className="form-hint">Format: 2026/2027</span></label>
            <label className="form-group"><span className="form-label">Season</span><select className="form-input" value={form.season} onChange={(e) => setForm({ ...form, season: e.target.value })}><option>winter</option><option>spring</option><option>summer</option></select></label>
          </div>
        </fieldset>
        {dateGroups.map(([legend, fields]) => <fieldset className="form-section" key={legend}><legend>{legend}</legend>
          <div className="form-grid">{fields.map((field) => <label className="form-group" key={field}><span className="form-label">{dateLabels[field]}</span><input className="form-input" type="date" required value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} /></label>)}</div>
        </fieldset>)}
        <div className="form-actions"><button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Save changes' : 'Create term'}</button>{editingId && <button type="button" className="btn-ghost" onClick={cancel}>Cancel</button>}</div>
      </form>
    </section>}
    {tab === 'list' && <section className="card admin-table-card"><div className="admin-section-heading"><h2>Academic terms</h2><span className="text-muted">{terms.length} terms</span></div>
      {loading ? <div className="admin-state"><LoadingState label="Loading terms…" rows={3} /></div> : terms.length === 0
        ? <div className="admin-state"><EmptyState title="No academic terms yet" action={<button type="button" className="btn-primary" onClick={() => setTab('form')}>Create the first term</button>}>Terms define the dates that control registration, advising and schedule swaps, so create one before building offerings.</EmptyState></div>
        : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Term</th><th>Term dates</th><th>Teaching dates</th><th>Deadlines</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{terms.map((term) => <tr key={term._id}><td><strong>{term.season} {term.academicYear}</strong></td><td data-label="Term dates">{dateValue(term.termStartDate)} – {dateValue(term.termEndDate)}</td><td data-label="Teaching dates">{dateValue(term.teachingStartDate)} – {dateValue(term.teachingEndDate)}</td><td data-label="Deadlines">Advising: {dateValue(term.advisingDeadline)}<br />Swap: {dateValue(term.swapDeadline)}</td><td className="row-actions"><button className="btn-ghost btn-sm" type="button" onClick={() => editTerm(term)} aria-label={`Edit ${term.season} ${term.academicYear}`}>Edit</button></td></tr>)}</tbody></table></div>}
    </section>}
  </main></div>;
}
