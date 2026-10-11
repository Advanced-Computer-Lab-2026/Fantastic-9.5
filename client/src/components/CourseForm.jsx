const NUMBER_FIELDS = ['creditHours', 'recommendedSemester'];
const TEXT_FIELDS = [
  ['code', 'Course code'],
  ['name', 'Course name'],
  ['creditHours', 'Credit hours'],
  ['recommendedSemester', 'Recommended semester'],
  ['prerequisites', 'Prerequisites (course codes, comma separated)'],
];
const LIMITS = { creditHours: 8, recommendedSemester: 10 };

// Create / edit form for one catalogue course.
export function CourseForm({ form, editing, onChange, onSubmit, onCancel }) {
  return (
    <section className="card admin-form-card">
      <h2>{editing ? 'Edit course' : 'Add course'}</h2>
      <form onSubmit={onSubmit} className="admin-form">
        {TEXT_FIELDS.map(([key, label]) => {
          const numeric = NUMBER_FIELDS.includes(key);
          return (
            <label className="form-group" key={key}>
              <span className="form-label">{label}</span>
              <input className="form-input" required={key !== 'prerequisites'} type={numeric ? 'number' : 'text'}
                min={numeric ? 1 : undefined} max={LIMITS[key]} step={numeric ? 1 : undefined}
                value={form[key]} onChange={(e) => onChange({ ...form, [key]: e.target.value })} />
            </label>
          );
        })}
        <label className="form-group"><span className="form-label">Course type</span>
          <select className="form-input" value={form.type} onChange={(e) => onChange({ ...form, type: e.target.value })}>
            <option>core</option><option>elective</option><option>huma</option>
          </select>
        </label>
        <label className="form-group"><span className="form-label">Faculty / major</span>
          <select className="form-input" value={form.major} onChange={(e) => onChange({ ...form, major: e.target.value })}>
            <option>CS</option><option>DMET</option>
          </select>
        </label>
        <label className="form-group"><span className="form-label">Offering season</span>
          <select className="form-input" value={form.offeringSeason} onChange={(e) => onChange({ ...form, offeringSeason: e.target.value })}>
            <option>winter</option><option>spring</option><option>summer</option>
          </select>
        </label>
        <div className="admin-form-actions">
          <button className="btn-primary">{editing ? 'Save changes' : 'Add course'}</button>
          {editing && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
