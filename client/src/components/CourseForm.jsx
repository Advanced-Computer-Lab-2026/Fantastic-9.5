import { useRef, useState } from 'react';
import { Select } from './Select.jsx';
import { FieldError } from './FieldError.jsx';
import { WizardActions, WizardProgress, WizardReview } from './Wizard.jsx';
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

const TYPE_OPTIONS = [{ value: 'core', label: 'Core' }, { value: 'elective', label: 'Elective' }, { value: 'huma', label: 'HUMA' }];
const MAJOR_OPTIONS = [{ value: 'CS', label: 'CS' }, { value: 'DMET', label: 'DMET' }];
const SEASON_OPTIONS = [{ value: 'winter', label: 'Winter' }, { value: 'spring', label: 'Spring' }, { value: 'summer', label: 'Summer' }];
const labelOf = (options, value) => options.find((option) => option.value === value)?.label ?? value;

// Adding a course is a wizard, one section per step; each step checks only its own fields.
const WIZARD_STEPS = [
  { name: 'Course details', section: 'course', fields: ['code', 'name', 'creditHours'] },
  { name: 'Curriculum', section: 'curriculum', fields: ['recommendedSemester'] },
  { name: 'Prerequisites', section: 'prerequisites', fields: ['prerequisites'] },
  { name: 'Review and add', section: 'review', fields: [] },
];
const STEP_NAMES = WIZARD_STEPS.map((item) => item.name);

// Create / edit form for one catalogue course, grouped into course, curriculum and prerequisites.
// Editing shows every section at once; adding walks through them as a wizard.
export function CourseForm({ form, editing = false, title = 'Edit course', onChange, onSubmit, onCancel }) {
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(0);
  const formRef = useRef(null);
  const titleRef = useRef(null);
  const clear = (key) => setErrors((current) => (current[key] ? { ...current, [key]: '' } : current));
  const set = (key) => (event) => { clear(key); onChange({ ...form, [key]: event.target.value }); };
  const pick = (key) => (value) => onChange({ ...form, [key]: value });
  const fieldProps = (key) => ({ ...invalidProps(`course-${key}-error`, errors[key]) });
  const field = (key) => ({ error: errors[key], errorId: `course-${key}-error` });
  const number = (key) => ({ type: 'number', min: 1, max: LIMITS[key], step: 1, value: form[key], onChange: set(key), ...fieldProps(key) });
  const wizard = !editing;
  const current = WIZARD_STEPS[step];

  function show(found) {
    setErrors(found);
    if (!Object.keys(found).length) return false;
    requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    return true;
  }
  function goToStep(next) {
    setStep(next);
    requestAnimationFrame(() => titleRef.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const found = validateCourseForm(form);
    if (wizard && step < WIZARD_STEPS.length - 1) {
      const here = Object.fromEntries(Object.entries(found).filter(([key]) => current.fields.includes(key)));
      if (!show(here)) goToStep(step + 1);
      return;
    }
    if (show(found)) {
      // A problem left on an earlier step: go back to the first step that has one.
      if (wizard) setStep(WIZARD_STEPS.findIndex((item) => item.fields.some((key) => found[key])));
      return;
    }
    setSaving(true);
    try { await onSubmit(event); } finally { setSaving(false); }
  }

  const sections = {
    course: <fieldset className="form-section" key="course">
      {!wizard && <legend>Course</legend>}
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
          <Select value={form.type} onChange={pick('type')} options={TYPE_OPTIONS} />
        </Field>
      </div>
    </fieldset>,
    curriculum: <fieldset className="form-section" key="curriculum">
      {!wizard && <legend>Curriculum</legend>}
      <div className="form-grid">
        <Field label="Faculty / major">
          <Select value={form.major} onChange={pick('major')} options={MAJOR_OPTIONS} />
        </Field>
        <Field label="Recommended semester" hint="Whole number, 1 to 10" {...field('recommendedSemester')}>
          <input className="form-input" placeholder="5" {...number('recommendedSemester')} />
        </Field>
        <Field label="Offering season">
          <Select value={form.offeringSeason} onChange={pick('offeringSeason')} options={SEASON_OPTIONS} />
        </Field>
      </div>
    </fieldset>,
    prerequisites: <fieldset className="form-section" key="prerequisites">
      {!wizard && <legend>Prerequisites</legend>}
      <Field label="Prerequisites (course codes, comma separated)" hint="Optional. Leave empty if there are none." {...field('prerequisites')}>
        <input className="form-input" placeholder="CSEN 301, CSEN 401" value={form.prerequisites} onChange={set('prerequisites')} {...fieldProps('prerequisites')} />
      </Field>
    </fieldset>,
    review: <WizardReview key="review" items={[
      ['Course code', form.code.trim()],
      ['Course name', form.name.trim()],
      ['Credit hours', form.creditHours],
      ['Course type', labelOf(TYPE_OPTIONS, form.type)],
      ['Faculty / major', labelOf(MAJOR_OPTIONS, form.major)],
      ['Recommended semester', form.recommendedSemester],
      ['Offering season', labelOf(SEASON_OPTIONS, form.offeringSeason)],
      ['Prerequisites', form.prerequisites.split(',').map((item) => item.trim()).filter(Boolean).join(', ') || 'None'],
    ]} />,
  };

  if (wizard) {
    return (
      <section className="card admin-form-card">
        <form ref={formRef} className="wizard-form" onSubmit={submit} noValidate aria-labelledby="course-step-title">
          <WizardProgress steps={STEP_NAMES} step={step} label="Course creation steps" />
          <h2 ref={titleRef} tabIndex={-1} id="course-step-title">{current.name}</h2>
          {sections[current.section]}
          <WizardActions steps={STEP_NAMES} step={step} saving={saving} onBack={() => goToStep(step - 1)}
            finishLabel="Add course" />
        </form>
      </section>
    );
  }

  return (
    <section className="card admin-form-card">
      <h2>{title}</h2>
      <form ref={formRef} onSubmit={submit} noValidate>
        {sections.course}
        {sections.curriculum}
        {sections.prerequisites}
        <div className="form-actions">
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
          <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
