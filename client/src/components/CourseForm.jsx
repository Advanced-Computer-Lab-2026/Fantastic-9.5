const LIMITS = { creditHours: 8, recommendedSemester: 10 };

function Field({ label, hint, children }) {
  return (
    <label className="form-group">
      <span className="form-label">{label}</span>
      {children}
      {hint && <span className="form-hint">{hint}</span>}
    </label>
  );
}

// Create / edit form for one catalogue course, grouped into course, curriculum and prerequisites.
export function CourseForm({ form, editing, onChange, onSubmit, onCancel }) {
  const set = (key) => (event) => onChange({ ...form, [key]: event.target.value });
  const number = (key) => ({ type: 'number', min: 1, max: LIMITS[key], step: 1, required: true, value: form[key], onChange: set(key) });

  return (
    <section className="card admin-form-card">
      <h2>{editing ? 'Edit course' : 'Add course'}</h2>
      <form onSubmit={onSubmit}>
        <fieldset className="form-section">
          <legend>Course</legend>
          <div className="form-grid">
            <Field label="Course code" hint="Subject and number, e.g. CSEN 503">
              <input className="form-input" required placeholder="CSEN 503" value={form.code} onChange={set('code')} />
            </Field>
            <Field label="Course name">
              <input className="form-input" required placeholder="Introduction to Communication Networks" value={form.name} onChange={set('name')} />
            </Field>
            <Field label="Credit hours" hint="Whole number, 1 to 8">
              <input className="form-input" placeholder="4" {...number('creditHours')} />
            </Field>
            <Field label="Course type">
              <select className="form-input" value={form.type} onChange={set('type')}>
                <option>core</option><option>elective</option><option>huma</option>
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Curriculum</legend>
          <div className="form-grid">
            <Field label="Faculty / major">
              <select className="form-input" value={form.major} onChange={set('major')}>
                <option>CS</option><option>DMET</option>
              </select>
            </Field>
            <Field label="Recommended semester" hint="Whole number, 1 to 10">
              <input className="form-input" placeholder="5" {...number('recommendedSemester')} />
            </Field>
            <Field label="Offering season">
              <select className="form-input" value={form.offeringSeason} onChange={set('offeringSeason')}>
                <option>winter</option><option>spring</option><option>summer</option>
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Prerequisites</legend>
          <Field label="Prerequisites (course codes, comma separated)" hint="Optional. Leave empty if there are none.">
            <input className="form-input" placeholder="CSEN 301, CSEN 401" value={form.prerequisites} onChange={set('prerequisites')} />
          </Field>
        </fieldset>

        <div className="form-actions">
          <button className="btn-primary">{editing ? 'Save changes' : 'Add course'}</button>
          {editing && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
