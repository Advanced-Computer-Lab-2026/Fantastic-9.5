import { BackLink } from '../components/BackLink.jsx';
import { useEffect, useRef, useState } from 'react';
import { FieldError } from '../components/FieldError.jsx';
import { invalidProps } from '../utils/fieldErrors.js';
import { EmptyState } from '../components/EmptyState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { TermOfferings } from '../components/TermOfferings.jsx';
import { createTermApi, getTermsApi, updateTermApi } from '../api/termsApi.js';
import './AdminPages.css';
import { Select } from '../components/Select.jsx';
import { WizardActions, WizardProgress, WizardReview } from '../components/Wizard.jsx';

const emptyTerm = { academicYear: '', season: 'winter', termStartDate: '', termEndDate: '', teachingStartDate: '', teachingEndDate: '', advisingDeadline: '', swapDeadline: '' };
const dateFields = [['termStartDate', 'Term start'], ['termEndDate', 'Term end'], ['teachingStartDate', 'Teaching start'], ['teachingEndDate', 'Teaching end'], ['advisingDeadline', 'Advising deadline'], ['swapDeadline', 'Whole-schedule swap deadline']];
const dateLabels = Object.fromEntries(dateFields);
const dateGroups = [['Term dates', ['termStartDate', 'termEndDate']], ['Teaching dates', ['teachingStartDate', 'teachingEndDate']], ['Deadlines', ['advisingDeadline', 'swapDeadline']]];

const TABS = [{ id: 'list', label: 'All terms' }, { id: 'create', label: 'Create term' }];

function dateValue(value) { return value ? new Date(value).toISOString().slice(0, 10) : ''; }
const termName = (term) => `${term.season} ${term.academicYear}`;

// Each problem is shown beside its own field before the form is sent (design.md rule 15).
function validateTermForm(form) {
  const errors = {};
  const year = /^(\d{4})\/(\d{4})$/.exec(form.academicYear.trim());
  if (!form.academicYear.trim()) errors.academicYear = 'Enter the academic year.';
  else if (!year || Number(year[2]) !== Number(year[1]) + 1) errors.academicYear = 'Use two consecutive years, for example 2026/2027.';
  dateFields.forEach(([field, label]) => { if (!form[field]) errors[field] = `Choose the ${label.toLowerCase()} date.`; });
  const after = (later, earlier, message) => {
    if (!errors[later] && !errors[earlier] && form[later] < form[earlier]) errors[later] = message;
  };
  after('termEndDate', 'termStartDate', 'The term must end on or after its start date.');
  after('teachingEndDate', 'teachingStartDate', 'Teaching must end on or after it starts.');
  after('teachingStartDate', 'termStartDate', 'Teaching cannot start before the term starts.');
  after('termEndDate', 'teachingEndDate', 'Teaching cannot end after the term ends.');
  return errors;
}

const SEASON_OPTIONS = [{ value: 'winter', label: 'Winter' }, { value: 'spring', label: 'Spring' }, { value: 'summer', label: 'Summer' }];

// Creating a term is a wizard. Term and teaching dates share a step because they are checked
// against each other; each step checks only its own fields before moving on.
const WIZARD_STEPS = [
  { name: 'Year and season', fields: ['academicYear'] },
  { name: 'Term and teaching dates', fields: ['termStartDate', 'termEndDate', 'teachingStartDate', 'teachingEndDate'], groups: ['Term dates', 'Teaching dates'] },
  { name: 'Deadlines', fields: ['advisingDeadline', 'swapDeadline'], groups: ['Deadlines'] },
  { name: 'Review and create', fields: [] },
];
const STEP_NAMES = WIZARD_STEPS.map((item) => item.name);

// The term fields, shared by the create wizard and the edit view (each passes its own form state).
function TermForm({ title, form, setForm, saving, submitLabel, onSubmit, onCancel, wizard = false }) {
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(0);
  const formRef = useRef(null);
  const titleRef = useRef(null);
  const current = WIZARD_STEPS[step];
  const update = (field, value) => {
    setErrors((existing) => (existing[field] ? { ...existing, [field]: '' } : existing));
    setForm({ ...form, [field]: value });
  };
  const show = (found) => {
    setErrors(found);
    if (!Object.keys(found).length) return false;
    requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    return true;
  };
  const goToStep = (next) => { setStep(next); requestAnimationFrame(() => titleRef.current?.focus()); };
  const submit = (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateTermForm(form);
    if (wizard && step < WIZARD_STEPS.length - 1) {
      const here = Object.fromEntries(Object.entries(found).filter(([field]) => current.fields.includes(field)));
      if (!show(here)) goToStep(step + 1);
      return;
    }
    if (show(found)) {
      // A problem left on an earlier step: go back to the first step that has one.
      if (wizard) setStep(WIZARD_STEPS.findIndex((item) => item.fields.some((field) => found[field])));
      return;
    }
    onSubmit(event);
  };
  const errorId = (field) => `term-${field}-error`;
  const yearSection = <fieldset className="form-section" key="term">{!wizard && <legend>Term</legend>}
    <div className="form-grid">
      <label className="form-group"><span className="form-label">Academic year</span>
        <input className="form-input" placeholder="2026/2027" value={form.academicYear} onChange={(e) => update('academicYear', e.target.value)}
          {...invalidProps(errorId('academicYear'), errors.academicYear)} />
        {!errors.academicYear && <span className="form-hint">Format: 2026/2027</span>}
        <FieldError id={errorId('academicYear')}>{errors.academicYear}</FieldError>
      </label>
      <label className="form-group"><span className="form-label">Season</span><Select value={form.season} onChange={(season) => setForm({ ...form, season })} options={SEASON_OPTIONS} /></label>
    </div>
  </fieldset>;
  const dateSection = ([legend, fields]) => <fieldset className="form-section" key={legend}><legend>{legend}</legend>
    <div className="form-grid">{fields.map((field) => <label className="form-group" key={field}><span className="form-label">{dateLabels[field]}</span>
      <input className="form-input" type="date" value={form[field]} onChange={(e) => update(field, e.target.value)}
        {...invalidProps(errorId(field), errors[field])} />
      <FieldError id={errorId(field)}>{errors[field]}</FieldError>
    </label>)}</div>
  </fieldset>;

  if (wizard) {
    const season = SEASON_OPTIONS.find((option) => option.value === form.season)?.label;
    return <section className="card admin-form-card">
      <form ref={formRef} className="wizard-form" onSubmit={submit} noValidate aria-labelledby="term-step-title">
        <WizardProgress steps={STEP_NAMES} step={step} label="Term creation steps" />
        <h2 ref={titleRef} tabIndex={-1} id="term-step-title">{current.name}</h2>
        {step === 0 && yearSection}
        {current.groups && dateGroups.filter(([legend]) => current.groups.includes(legend)).map(dateSection)}
        {step === WIZARD_STEPS.length - 1 && <WizardReview items={[
          ['Academic year', form.academicYear.trim()], ['Season', season],
          ...dateFields.map(([field, label]) => [label, form[field]]),
        ]} />}
        <WizardActions steps={STEP_NAMES} step={step} saving={saving} onBack={() => goToStep(step - 1)} finishLabel={submitLabel} />
      </form>
    </section>;
  }

  return <section className="card admin-form-card"><h2>{title}</h2>
    <form ref={formRef} onSubmit={submit} noValidate>
      {yearSection}
      {dateGroups.map(dateSection)}
      <div className="form-actions"><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>{onCancel && <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel</button>}</div>
    </form>
  </section>;
}

const TERM_VIEWS = [{ id: 'dates', label: 'Dates' }, { id: 'offerings', label: 'Offerings' }];
const formFromTerm = (term) => ({ academicYear: term.academicYear, season: term.season, ...Object.fromEntries(dateFields.map(([field]) => [field, dateValue(term[field])])) });

// Read-only summary of a term's dates, in the same groups as the form.
function TermDates({ term }) {
  return <section className="card term-dates" aria-label="Term dates">
    {dateGroups.map(([legend, fields]) => <div key={legend} className="term-dates-group">
      <h3>{legend}</h3>
      <dl>{fields.map((field) => <div key={field}><dt>{dateLabels[field]}</dt><dd>{dateValue(term[field]) || '—'}</dd></div>)}</dl>
    </div>)}
  </section>;
}

export function TermsPage({ onViewOfferings }) {
  const [terms, setTerms] = useState([]);
  // Create and edit keep separate state, so opening a term never leaks into "Create term".
  const [createForm, setCreateForm] = useState(emptyTerm);
  const [openTerm, setOpenTerm] = useState(null); // the term being viewed, or null
  const [termView, setTermView] = useState('dates');
  const [editing, setEditing] = useState(false); // whether the open term's dates are being edited
  const [editForm, setEditForm] = useState(emptyTerm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('list');

  async function load() {
    setLoading(true);
    try { const data = await getTermsApi(); setTerms(data); setError(''); return data; } catch (requestError) { setError(requestError.message); return null; } finally { setLoading(false); }
  }
  useEffect(() => {
    getTermsApi()
      .then((data) => { setTerms(data); setError(''); })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  // Leaving the open term closes it and discards any unsaved edit.
  function changeTab(id) {
    if (id !== 'term') { setOpenTerm(null); setEditing(false); setEditForm(emptyTerm); }
    setError(''); setNotice(''); setTab(id);
  }
  function openTermView(term) {
    setOpenTerm(term); setTermView('dates'); setEditing(false);
    setNotice(''); setError(''); setTab('term');
  }
  function startEdit() {
    setEditForm(formFromTerm(openTerm)); setEditing(true); setTermView('dates'); setNotice(''); setError('');
  }
  function changeTermView(id) {
    if (id !== 'dates') setEditing(false); // switching away abandons the unsaved edit
    setTermView(id);
  }

  async function submitCreate(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await createTermApi(createForm);
      setCreateForm(emptyTerm); changeTab('list'); setNotice('Academic term created.'); await load();
    } catch (requestError) { setError(requestError.message); } finally { setSaving(false); }
  }
  // Saving keeps you on the term, now showing its updated dates.
  async function submitEdit(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await updateTermApi(openTerm._id, editForm);
      const fresh = await load();
      setOpenTerm(fresh?.find((term) => term._id === openTerm._id) ?? openTerm);
      setEditing(false); setNotice('Academic term updated.');
    } catch (requestError) { setError(requestError.message); } finally { setSaving(false); }
  }

  const tabs = openTerm ? [...TABS, { id: 'term', label: termName(openTerm) }] : TABS;

  return <div className="page admin-page"><Navbar /><main className="page-main admin-main">
    <BackLink />
    <PageHeader title={<>Terms <span className="coral-text">&amp; seasons</span></>} />
    <SectionTabs label="Term sections" tabs={tabs} active={tab} onChange={changeTab} />
    {error && <p className="alert-error" role="alert">{error}</p>}{notice && <p className="alert-success" role="status">{notice}</p>}
    {tab === 'create' && <TermForm wizard title="Create academic term" form={createForm} setForm={setCreateForm} saving={saving} submitLabel="Create term" onSubmit={submitCreate} />}
    {tab === 'term' && openTerm && <>
      <div className="term-view-heading">
        <h2>{termName(openTerm)}</h2>
        {!editing && <IconButton icon="edit" label={`Edit ${termName(openTerm)}`} onClick={startEdit} />}
      </div>
      <SectionTabs label={`${termName(openTerm)} sections`} tabs={TERM_VIEWS} active={termView} onChange={changeTermView} />
      {termView === 'dates' && (editing
        ? <TermForm key={openTerm._id} title={`Edit ${termName(openTerm)}`} form={editForm} setForm={setEditForm} saving={saving} submitLabel="Save changes" onSubmit={submitEdit} onCancel={() => setEditing(false)} />
        : <TermDates term={openTerm} />)}
      {termView === 'offerings' && <TermOfferings term={openTerm} onManage={onViewOfferings} />}
    </>}
    {tab === 'list' && <section className="card admin-table-card"><div className="admin-section-heading"><h2>Academic terms</h2><span className="text-muted">{terms.length} terms</span></div>
      {loading ? <div className="admin-state"><LoadingState label="Loading terms…" rows={3} /></div> : terms.length === 0
        ? <div className="admin-state"><EmptyState title="No academic terms yet" action={<button type="button" className="btn-primary" onClick={() => changeTab('create')}>Create the first term</button>}>Terms define the dates that control registration, advising and schedule swaps, so create one before building offerings.</EmptyState></div>
        : <div className="data-table-wrap"><table className="data-table terms-table"><thead><tr><th>Term</th><th>Term dates</th><th>Teaching dates</th><th>Deadlines</th></tr></thead><tbody>{terms.map((term) => <tr key={term._id} className="clickable-row" onClick={() => openTermView(term)}><td><button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); openTermView(term); }} aria-label={`Open ${termName(term)}`}>{termName(term)}</button></td><td data-label="Term dates">{dateValue(term.termStartDate)} – {dateValue(term.termEndDate)}</td><td data-label="Teaching dates">{dateValue(term.teachingStartDate)} – {dateValue(term.teachingEndDate)}</td><td data-label="Deadlines">Advising: {dateValue(term.advisingDeadline)}<br />Swap: {dateValue(term.swapDeadline)}</td></tr>)}</tbody></table></div>}
    </section>}
  </main></div>;
}
