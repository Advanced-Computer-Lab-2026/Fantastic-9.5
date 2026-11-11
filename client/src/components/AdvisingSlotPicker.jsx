import { useState } from 'react';
import { LoadingState } from './LoadingState.jsx';
import { useAdvisingCourseSlots } from '../hooks/useAdvisingCourseSlots.js';
import { capitalize, sessionsLabel } from '../utils/scheduleFormat.js';

function seatsLabel(slot) {
  if (slot.assigned) return `Assigned · ${slot.remainingCapacity} of ${slot.capacity} seats left`;
  if (slot.full) return `Full · 0 of ${slot.capacity} seats left`;
  return `${slot.remainingCapacity} of ${slot.capacity} seats left`;
}

// #75 view a course's groups with remaining capacity; #76 assign and #77 change them.
// Full groups and groups that clash with the rest of the draft cannot be picked.
export function AdvisingSlotPicker({ studentId, course, version, saving, onSave, onClose }) {
  const slots = useAdvisingCourseSlots(studentId, course.courseId, version);
  const [choices, setChoices] = useState({});
  const data = slots.data;
  const chosen = (type) => choices[type] ?? data?.assigned[type] ?? '';
  const changes = data ? Object.fromEntries(Object.entries(choices).filter(([type, id]) => id && id !== data.assigned[type])) : {};
  const hasAssigned = data && data.requiredSlotTypes.some((type) => data.assigned[type]);

  async function submit(event) {
    event.preventDefault();
    if (await onSave(course, changes)) setChoices({});
  }

  return <section className="advising-slot-picker" aria-labelledby="slot-picker-title">
    <header className="advising-draft-course-head">
      <h4 id="slot-picker-title">Groups for {course.code} · {course.name}</h4>
      <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Close</button>
    </header>
    {slots.loading ? <LoadingState label="Loading groups…" />
      : slots.error ? <p className="alert-error" role="alert">{slots.error}</p>
        : <form onSubmit={submit}>
          {!data.course.isPublished && <p className="alert-error" role="alert">
            This offering is not published, so groups cannot be assigned until an Administrator publishes it.
          </p>}
          {data.requiredSlotTypes.map((type) => <fieldset className="advising-slot-group" key={type}>
            <legend>{capitalize(type)} groups</legend>
            {data.groups[type].length ? data.groups[type].map((slot) => {
              const blocked = !slot.assigned && (slot.full || slot.clashesWith.length > 0);
              return <label className={`advising-slot-option${blocked ? ' is-blocked' : ''}`} key={slot.slotId}>
                <input type="radio" name={type} value={slot.slotId} checked={chosen(type) === slot.slotId} disabled={blocked || saving}
                  onChange={() => setChoices((current) => ({ ...current, [type]: slot.slotId }))} />
                <span>
                  <strong>Group {slot.groupNumber}</strong> · {sessionsLabel(slot.sessions)}
                  <small className={slot.full ? 'advising-slot-warning' : 'student-muted'}> · {seatsLabel(slot)}</small>
                  {slot.clashesWith.length > 0 && <small className="advising-slot-warning"> · Clashes with {slot.clashesWith.join(', ')}</small>}
                </span>
              </label>;
            }) : <p className="student-muted">No {type} groups exist for this offering. Ask an Administrator to add one.</p>}
          </fieldset>)}
          <div className="advising-draft-course-actions">
            <button type="submit" className="btn-primary" disabled={saving || !Object.keys(changes).length || !data.course.isPublished}>
              {saving ? 'Saving…' : hasAssigned ? 'Save group changes' : 'Assign groups'}
            </button>
            {Object.keys(choices).length > 0 && <button type="button" className="btn-ghost" disabled={saving} onClick={() => setChoices({})}>
              Undo selection
            </button>}
          </div>
        </form>}
  </section>;
}
