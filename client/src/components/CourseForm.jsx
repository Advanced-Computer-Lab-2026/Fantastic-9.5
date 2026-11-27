import { useRef, useState } from 'react';
import { Select } from './Select.jsx';
import { FieldError } from './FieldError.jsx';
import { invalidProps } from '../utils/fieldErrors.js';
const LIMITS = { creditHours: 8, recommendedSemester: 10 };
const CODE_PATTERN = /^[A-Za-z]{2,6}\s?\d{3,4}[A-Za-z]?$/;
const CODE_LIST = /^\s*([A-Za-z]{2,6}\s?\d{3,4}[A-Za-z]?\s*(,\s*|$))*$/;

function Field({ label, hint, error, errorId, children }) {
  return (
    <label className="form-group">
      <span className="form-label">{label}</span>
      {children}
      {hint && !error && <span className="form-hint">{hint}</span>}
      <FieldError id={errorId}>{error}</FieldError>
    </label>
  );
}

function wholeNumberError(value, max, name) {
  const number = Number(value);
  if (value === '' || value == null) return `Enter the ${name}.`;
  if (!Number.isInteger(number) || number < 1 || number > max) return `Enter a whole number from 1 to ${max}.`;
  return '';
}

// Checks every field locally so each problem is shown beside its field before anything is sent.
function validateCourseForm(form) {
  const errors = {};
  if (!form.code.trim()) errors.code = 'Enter the course code.';
  else if (!CODE_PATTERN.test(form.code.trim())) errors.code = 'Use letters then three digits, for example CSEN 503.';
  if (!form.name.trim()) errors.name = 'Enter the course name.';
  const hours = wholeNumberError(form.creditHours, LIMITS.creditHours, 'credit hours');
  if (hours) errors.creditHours = hours;
  const semester = wholeNumberError(form.recommendedSemester, LIMITS.recommendedSemester, 'recommended semester');
  if (semester) errors.recommendedSemester = semester;
  if (form.prerequisites && !CODE_LIST.test(form.prerequisites)) {
    errors.prerequisites = 'List course codes separated by commas, for example CSEN 301, CSEN 401.';
  }
  return errors;
}

// Create / edit form for one catalogue course, grouped into course, curriculum and prerequisites.
export function CourseForm({ form, editing, onChange, onSubmit, onCancel }) {
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const clear = (key) => setErrors((current) => (current[key] ? { ...current, [key]: '' } : current));
  const set = (key) => (event) => { clear(key); onChange({ ...form, [key]: event.target.value }); };
  const pick = (key) => (value) => onChange({ ...form, [key]: value });
  const fieldProps = (key) => ({ ...invalidProps(`course-${key}-error`, errors[key]) });
  const field = (key) => ({ error: errors[key], errorId: `course-${key}-error` });
  const number = (key) => ({ type: 'number', min: 1, max: LIMITS[key], step: 1, value: form[key], onChange: set(key), ...fieldProps(key) });

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const found = validateCourseForm(form);
    setErrors(found);
    if (Object.keys(found).length) {
      formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    setSaving(true);
    try { await onSubmit(event); } finally { setSaving(false); }
  }

  return (
    <section className="card admin-form-card">
      <h2>{editing ? 'Edit course' : 'Add course'}</h2>
      <form ref={formRef} onSubmit={submit} noValidate>
        <fieldset className="form-section">
          <legend>Course</legend>
          <div className="form-grid">
            <Field label="Course code" hint="Subject and number, e.g. CSEN 503" {...field('code')}>
              <input className="form-input" placeholder="CSEN 503" value={form.code} onChange={set('code')} {...fieldProps('code')} />
            </Field>
            <Field label="Course name" {...field('name')}>
              <input className="form-input" placeholder="Introduction to Communication Networks" value={form.name} onChange={set('name')} {...fieldProps('name')} />
            </Field>
            <Field label="Credit hours" hint="Whole number, 1 to 8" {...field('creditHours')}>
              <input className="form-input" placeholder="4" {...number('creditHours')} />
            </Field>
            <Field label="Course type">
              <Select value={form.type} onChange={pick('type')}
                options={[{ value: 'core', label: 'Core' }, { value: 'elective', label: 'Elective' }, { value: 'huma', label: 'HUMA' }]} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Curriculum</legend>
          <div className="form-grid">
            <Field label="Faculty / major">
              <Select value={form.major} onChange={pick('major')}
                options={[{ value: 'CS', label: 'CS' }, { value: 'DMET', label: 'DMET' }]} />
            </Field>
            <Field label="Recommended semester" hint="Whole number, 1 to 10" {...field('recommendedSemester')}>
              <input className="form-input" placeholder="5" {...number('recommendedSemester')} />
            </Field>
            <Field label="Offering season">
              <Select value={form.offeringSeason} onChange={pick('offeringSeason')}
                options={[{ value: 'winter', label: 'Winter' }, { value: 'spring', label: 'Spring' }, { value: 'summer', label: 'Summer' }]} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Prerequisites</legend>
          <Field label="Prerequisites (course codes, comma separated)" hint="Optional. Leave empty if there are none." {...field('prerequisites')}>
            <input className="form-input" placeholder="CSEN 301, CSEN 401" value={form.prerequisites} onChange={set('prerequisites')} {...fieldProps('prerequisites')} />
          </Field>
        </fieldset>

        <div className="form-actions">
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add course'}</button>
          {editing && <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
