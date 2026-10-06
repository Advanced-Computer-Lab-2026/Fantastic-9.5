import { Navbar } from '../components/Navbar.jsx';
import { TemplateCoursePicker } from '../components/TemplateCoursePicker.jsx';
import { TemplateWeekPreview } from '../components/TemplateWeekPreview.jsx';
import { useScheduleTemplate } from '../hooks/useScheduleTemplate.js';
import './ScheduleTemplatePage.css';

export function ScheduleTemplatePage({ onBack }) {
  const template = useScheduleTemplate();
  const { scope, options, entries, created, loading, saving, loadError, saveError } = template;
  const ready = scope.term && scope.major && scope.semester;
  const term = options.terms.find((item) => item._id === scope.term);
  const selected = options.offerings.filter((offering) => entries.some((entry) => entry.offering === offering._id));
  const complete = entries.length > 0 && selected.length === entries.length && selected.every((offering) => {
    const entry = entries.find((item) => item.offering === offering._id);
    return offering.requiredSlotTypes.every((type) => entry[`${type}Slot`]);
  });

  function submit(event) {
    event.preventDefault();
    template.submit();
  }

  return <div className="template-page">
    <Navbar />
    <main className="template-main">
      <button className="btn-ghost" type="button" onClick={onBack} disabled={saving}>← Back to student directory</button>
      <header className="template-header">
        <span className="badge badge-cloud">Normal students · Coordinator</span>
        <h1>Create a <span className="coral-text">schedule template</span></h1>
        <p>Build a standard week for one major, semester and study group.</p>
      </header>

      {created ? <section className="card template-confirmation" aria-label="Created template">
        <p className="alert-success" role="status">Schedule template created successfully.</p>
        <h2>{created.major} · Semester {created.semester} · Group {created.groupNumber}</h2>
        <p>{term?.season} {term?.academicYear} · {created.entries.length} {created.entries.length === 1 ? 'course' : 'courses'}</p>
        <span className="badge badge-butter">Draft template</span>
        <p className="template-muted">Saved for this study group. Students have not been assigned yet.</p>
        <button className="btn-primary" type="button" onClick={template.createAnother}>Create another template</button>
      </section> : <form onSubmit={submit}>
        {loadError && <div className="alert-error" role="alert">{loadError}{' '}
          <button type="button" className="btn-quick" onClick={template.refresh}>Retry loading</button>
        </div>}
        <fieldset disabled={saving} className="template-fieldset">
          <section className="card template-details" aria-label="Template details">
            <h2>Study group</h2>
            <div className="template-details-grid">
              <label className="form-group"><span className="form-label">Academic term</span>
                <select className="form-input" required value={scope.term} onChange={(event) => template.changeScope('term', event.target.value)}>
                  <option value="">Choose term</option>
                  {options.terms.map((item) => <option key={item._id} value={item._id}>{item.season} {item.academicYear}</option>)}
                </select>
              </label>
              <label className="form-group"><span className="form-label">Major</span>
                <select className="form-input" required value={scope.major} onChange={(event) => template.changeScope('major', event.target.value)}>
                  <option value="">Choose major</option>
                  {options.majors.map((major) => <option key={major} value={major}>{major}</option>)}
                </select>
              </label>
              <label className="form-group"><span className="form-label">Semester</span>
                <select className="form-input" required value={scope.semester} onChange={(event) => template.changeScope('semester', event.target.value)}>
                  <option value="">Choose semester</option>
                  {options.semesters.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                </select>
              </label>
              <label className="form-group"><span className="form-label">Study group number</span>
                <input className="form-input" type="number" min="1" step="1" required value={template.groupNumber}
                  onChange={(event) => template.setGroupNumber(event.target.value)} placeholder="e.g. 3" />
              </label>
            </div>
            {!loading && !loadError && options.terms.length === 0 && <p className="template-empty">No academic terms yet. Ask an Administrator to create a term first.</p>}
          </section>
          <section className="card template-offerings" aria-label="Published courses and groups" aria-busy={loading}>
            <div className="template-section-heading"><h2>Courses & groups</h2>
              {ready && <button type="button" className="btn-quick" disabled={loading} onClick={template.refresh}>Refresh offerings</button>}
            </div>
            <p className="template-muted">Select published courses and all required lecture, tutorial and lab groups. Creating a template does not reserve seats.</p>
            {loading ? <p className="template-empty" role="status">Loading template options…</p>
              : loadError ? <p className="template-empty">Offerings could not be loaded. Use Retry loading above.</p>
              : !ready ? <p className="template-empty">Choose a term, major and semester to see eligible offerings.</p>
              : options.offerings.length === 0 ? <p className="template-empty">No published offerings match this major and semester. Ask an Administrator to publish the required offerings.</p>
              : <TemplateCoursePicker offerings={options.offerings} entries={entries} onToggle={template.toggleCourse} onSlotChange={template.changeSlot} />}
          </section>
          <TemplateWeekPreview offerings={options.offerings} entries={entries} weekDays={options.weekDays} />
          {saveError && <p className="alert-error" role="alert">{saveError}</p>}
          <div className="template-actions">
            <p>{entries.length} {entries.length === 1 ? 'course' : 'courses'} · {selected.reduce((sum, offering) => sum + offering.course.creditHours, 0)} total hours</p>
            <button className="btn-primary" type="submit" disabled={loading || Boolean(loadError) || !complete || saving}>
              {saving ? 'Creating template…' : 'Create template'}
            </button>
          </div>
        </fieldset>
      </form>}
      {created && <TemplateWeekPreview offerings={options.offerings} entries={entries} weekDays={options.weekDays} />}
    </main>
  </div>;
}
