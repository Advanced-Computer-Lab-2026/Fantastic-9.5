import { useEffect, useRef, useState } from 'react';
import { BackLink } from './BackLink.jsx';
import { CourseTypeBadge } from './CourseTypeBadge.jsx';
import { OfferingInstructorPicker } from './OfferingInstructorPicker.jsx';
import { SessionsEditor } from './SessionsEditor.jsx';
import { useCourseOfferings } from '../hooks/useCourseOfferings.js';
import { useOfferingCreateData } from '../hooks/useOfferingCreateData.js';
import { useOfferingRequirements } from '../hooks/useOfferingRequirements.js';
import { blankSession, capitalize, sessionsLabel } from '../utils/scheduleFormat.js';
import { Select } from './Select.jsx';
import { LoadingState } from './LoadingState.jsx';

const STEPS = ['Term and course', 'Instructors', 'Lectures, tutorials and labs', 'Review and create'];
const groupKey = group => `${group.major}-${group.semester}`;
const newGroup = (type, groupNumber, sessions, key) => ({
  key, type, groupNumber, capacity: '', sessions: Array.from({ length: sessions }, blankSession),
});
const groupLabel = slot => `${capitalize(slot.type)} group ${slot.groupNumber}`;
const overlaps = (a, b) => a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;

function groupError(slots, requirements) {
  const used = new Set();
  const meetings = [];
  for (const slot of slots) {
    const key = `${slot.type}-${slot.groupNumber}`;
    if (used.has(key)) return `${groupLabel(slot)} appears twice. Choose a different group number.`;
    used.add(key);
    const expected = requirements.slotTypes.find(item => item.type === slot.type).sessions;
    if (slot.sessions.length !== expected) return `${groupLabel(slot)} needs ${expected} weekly session(s).`;
    for (const [index, session] of slot.sessions.entries()) {
      const where = `${groupLabel(slot)}, session ${index + 1}`;
      if (session.startMinute >= session.endMinute) return `${where}: end time must be after start time.`;
      if (!session.room.trim()) return `${where}: enter a room.`;
      const clash = meetings.find(previous => overlaps(session, previous.session)
        && (previous.key === key || previous.session.room.trim() === session.room.trim()));
      if (clash) return `${where} overlaps ${clash.where}.`;
      meetings.push({ key, where, session });
    }
  }
  return '';
}

function readProgress(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    return saved && Number.isInteger(saved.step) && saved.step >= 0 && saved.step < STEPS.length ? saved : null;
  } catch { return null; }
}

export function OfferingCreateForm({ terms, termsLoading, userId, onCreated }) {
  const progressKey = `offering-create-v1:${userId}`;
  const [initial] = useState(() => readProgress(progressKey));
  const [step, setStep] = useState(initial?.draft ? initial.step : 0);
  const [termId, setTermId] = useState(initial?.termId ?? '');
  const [courseId, setCourseId] = useState(initial?.courseId ?? '');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState(initial?.draft ?? null);
  useEffect(() => {
    try {
      sessionStorage.setItem(progressKey, JSON.stringify({ step, termId, courseId, draft }));
    } catch { /* The wizard still works when storage is unavailable. */ }
  }, [progressKey, step, termId, courseId, draft]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const nextKey = useRef(Math.max(-1, ...(initial?.draft?.slots ?? []).map(slot => slot.key)) + 1);
  const title = useRef(null);
  const invalid = useRef(null);
  const coursePicker = useRef(null);
  const { catalogue, create } = useOfferingCreateData();
  const term = terms.find(item => item._id === termId);
  const offered = useCourseOfferings({ termId }, Boolean(termId));
  const requirements = useOfferingRequirements(courseId);
  const rule = requirements.data;
  const selected = (catalogue.data ?? []).find(course => course._id === courseId);
  const offeredIds = new Set(offered.offerings.map(offering => offering.course._id));
  const choices = (catalogue.data ?? []).filter(course => course.offeringSeasons.includes(term?.season)
    && `${course.code} ${course.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const termLabel = term && `${term.academicYear} · ${capitalize(term.season)}`;

  function navigate(next) {
    setError('');
    setStep(next);
    title.current?.focus();
  }

  function changeTerm(value) {
    setTermId(value);
    setError('');
    setSearch('');
    // A different term can have different room occupancy and an existing offering for the course.
    setCourseId('');
    setDraft(null);
  }

  function fail(message, target) {
    setError(message);
    if (target) target.focus();
    else requestAnimationFrame(() => invalid.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    if (step === 0) {
      if (!rule || offeredIds.has(courseId) || offered.loading || offered.error) {
        fail('Choose an available course for this term.', coursePicker.current);
        return;
      }
      if (!draft) setDraft({
        instructors: [], eligible: rule.eligibleGroups.map(groupKey), isPublished: false,
        slots: rule.slotTypes.map(({ type, sessions }) => newGroup(type, 1, sessions, nextKey.current++)),
      });
    }
    if (step === 2) {
      const problem = groupError(draft.slots, rule);
      if (problem) { fail(problem); return; }
    }
    if (step < 3) { navigate(step + 1); return; }
    if (draft.isPublished && !draft.instructors.length) {
      fail('Choose at least one instructor before publishing, or save the offering unpublished.');
      return;
    }

    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const created = await create({
        courseId, termId, instructors: draft.instructors, isPublished: draft.isPublished,
        eligibleGroups: rule.eligibleGroups.filter(group => draft.eligible.includes(groupKey(group))),
        slots: draft.slots.map(({ type, groupNumber, capacity, sessions }) =>
          ({ type, groupNumber: Number(groupNumber), capacity: Number(capacity), sessions })),
      });
      try { sessionStorage.removeItem(progressKey); } catch { /* Storage is optional. */ }
      onCreated(created);
    } catch (requestError) { fail(requestError.message); }
    finally { pending.current = false; setSaving(false); }
  }

  function patchDraft(patch) { setDraft(previous => ({ ...previous, ...patch })); }
  function patchGroup(key, patch) {
    setDraft(previous => ({ ...previous, slots: previous.slots.map(slot => slot.key === key ? { ...slot, ...patch } : slot) }));
  }

  if (step > 0 && (!term || !rule || !selected)) {
    const loading = termsLoading || requirements.loading || catalogue.loading;
    return <section className="card">
      <h2>Resume offering</h2>
      {loading ? <LoadingState label="Loading your offering details…" />
        : <p className="alert-error" role="alert">The saved term or course could not be loaded. Return to the first step to review it.</p>}
      <BackLink label="term and course" onClick={() => navigate(0)} />
    </section>;
  }

  return <form className="card offering-form" onSubmit={submit} aria-labelledby="offering-step-title">
    <ol className="offering-progress" aria-label="Offering creation steps">
      {STEPS.map((name, index) => <li key={name} aria-current={index === step ? 'step' : undefined}>
        <span className="offering-step-number">{index + 1}</span><span>{name}{index < step && <small>Complete</small>}</span>
      </li>)}
    </ol>
    <h2 ref={title} tabIndex={-1} id="offering-step-title">{STEPS[step]}</h2>
    {error && <p ref={invalid} tabIndex={-1} className="alert-error" role="alert">{error}</p>}

    {step === 0 && <>
      <label className="form-group term-field"><span className="form-label">Academic term</span>
        <Select required value={termId} onChange={changeTerm} placeholder="Select a term"
          options={terms.map(item => ({ value: item._id, label: `${item.academicYear} · ${capitalize(item.season)}` }))} />
      </label>
      {term && <div className="course-picker">
        <label className="form-group"><span className="form-label">Find a catalogue course</span>
          <input ref={coursePicker} className="form-input" type="search" value={search} placeholder="Search by course code or name"
            onChange={event => setSearch(event.target.value)} />
        </label>
        {selected && <p role="status"><strong>Selected:</strong> {selected.code} · {selected.name}</p>}
        {(catalogue.loading || offered.loading || requirements.loading) && <LoadingState label="Loading course choices…" />}
        {[[catalogue.error, catalogue.retry], [offered.error, offered.reload], [requirements.error, requirements.reload]]
          .map(([message, retry], index) => message && <div key={index} className="alert-error" role="alert">{message}{' '}
            <button type="button" className="btn-ghost btn-sm" onClick={retry}>Try again</button></div>)}
        {!catalogue.loading && !catalogue.error && !offered.loading && !offered.error && (choices.length
          ? <div className="picker-results" aria-label="Courses eligible this term">
            {choices.map(course => <button key={course._id} type="button" className="pick-row"
              aria-pressed={course._id === courseId} disabled={offeredIds.has(course._id)}
              onClick={() => { if (course._id !== courseId) { setCourseId(course._id); setDraft(null); setError(''); } }}>
              <span><strong>{course.code}</strong><small>{course.name}</small></span>
              <span className="picker-meta">{offeredIds.has(course._id) ? 'Already offered' : <CourseTypeBadge type={course.type} />}</span>
            </button>)}
          </div> : <p className="form-hint">No eligible courses match this search for {termLabel}.</p>)}
      </div>}
    </>}

    {step === 1 && <OfferingInstructorPicker names={draft.instructors} onChange={instructors => patchDraft({ instructors })} />}

    {step === 2 && rule.slotTypes.map(({ type, sessions }) => <section className="slot-group" key={type}>
      <h3>{capitalize(type)} groups</h3>
      <p className="form-hint">{sessions} weekly {sessions === 1 ? 'session' : 'sessions'} per group</p>
      {draft.slots.filter(slot => slot.type === type).map(slot => <fieldset className="slot-card" key={slot.key}>
        <legend>{groupLabel(slot)}</legend>
        <div className="edit-grid">
          <label className="form-group"><span className="form-label">Group number</span>
            <input className="form-input" type="number" min="1" required value={slot.groupNumber}
              onChange={event => patchGroup(slot.key, { groupNumber: event.target.value })} />
          </label>
          <label className="form-group"><span className="form-label">Maximum capacity</span>
            <input className="form-input" type="number" min="1" required value={slot.capacity}
              onChange={event => patchGroup(slot.key, { capacity: event.target.value })} />
          </label>
        </div>
        <SessionsEditor label={groupLabel(slot)} sessions={slot.sessions} onChange={value => patchGroup(slot.key, { sessions: value })} />
        {draft.slots.filter(item => item.type === type).length > 1 && <div className="form-actions">
          <button className="btn-danger btn-sm" type="button"
            onClick={() => patchDraft({ slots: draft.slots.filter(item => item.key !== slot.key) })}>Remove {groupLabel(slot).toLowerCase()}</button>
        </div>}
      </fieldset>)}
      <div className="form-actions"><button type="button" className="btn-ghost" onClick={() => {
        const number = Math.max(0, ...draft.slots.filter(slot => slot.type === type).map(slot => Number(slot.groupNumber))) + 1;
        patchDraft({ slots: [...draft.slots, newGroup(type, number, sessions, nextKey.current++)] });
      }}>Add {type} group</button></div>
    </section>)}

    {step === 3 && <>
      <dl className="summary-grid">
        <div><dt>Term</dt><dd>{termLabel}</dd></div>
        <div><dt>Course</dt><dd>{selected.code} · {selected.name}</dd></div>
        <div><dt>Instructors</dt><dd>{draft.instructors.join(', ') || 'Unassigned'}</dd></div>
        <div><dt>Publication</dt><dd>{draft.isPublished ? 'Published on creation' : 'Unpublished'}</dd></div>
      </dl>
      <fieldset className="group-fieldset">
        <legend>Eligible major and semester groups</legend>
        {rule.eligibleGroups.map(group => <label key={groupKey(group)} className="check-option">
          <input type="checkbox" checked={draft.eligible.includes(groupKey(group))}
            onChange={event => patchDraft({ eligible: event.target.checked ? [...draft.eligible, groupKey(group)]
              : draft.eligible.filter(key => key !== groupKey(group)) })} />{group.major} · semester {group.semester}
        </label>)}
        {!draft.eligible.length && <p className="form-hint">With no groups selected, all curriculum groups are included.</p>}
      </fieldset>
      <dl className="offering-review-groups">
        {draft.slots.map(slot => <div key={slot.key}><dt>{groupLabel(slot)} · {slot.capacity} seats</dt><dd>{sessionsLabel(slot.sessions)}</dd></div>)}
      </dl>
      <label className="check-option"><input type="checkbox" checked={draft.isPublished}
        onChange={event => patchDraft({ isPublished: event.target.checked })} />Publish when created</label>
    </>}

    <div className="form-actions offering-wizard-actions">
      {step > 0 && <BackLink label={STEPS[step - 1].toLowerCase()} disabled={saving} onClick={() => navigate(step - 1)} />}
      <button className="btn-primary" type="submit" disabled={saving || (step === 0 && (!term || catalogue.loading || offered.loading || requirements.loading))}>
        {saving ? 'Creating…' : step === 3 ? 'Create offering' : 'Next'}
      </button>
    </div>
  </form>;
}
