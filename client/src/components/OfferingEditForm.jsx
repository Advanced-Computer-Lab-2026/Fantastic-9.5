import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { SessionsEditor } from './SessionsEditor.jsx';
import { blankSession, capitalize } from '../utils/scheduleFormat.js';
import { useOfferingRequirements } from '../hooks/useOfferingRequirements.js';
import { LoadingState } from './LoadingState.jsx';

const groupKey = (group) => `${group.major}-${group.semester}`;

// Edit an existing offering in one place: instructors, eligible groups and every lecture, tutorial and lab group.
// Deleting a saved group happens here too (after a confirmation), so the details table stays read-only.
export function OfferingEditForm({ offering, onSave, onDeleteSlot, onCancel }) {
  const requirements = useOfferingRequirements(offering.course._id);
  const curriculum = offering.course.curriculum ?? [];
  const choices = [...curriculum, ...offering.eligibleGroups.filter((group) => !curriculum.some((item) => groupKey(item) === groupKey(group)))];
  const [instructors, setInstructors] = useState(offering.instructors.join(', '));
  const [eligible, setEligible] = useState(offering.eligibleGroups.map(groupKey));
  const [slots, setSlots] = useState(() => offering.slots.map((slot) => ({
    _id: slot._id, type: slot.type, groupNumber: slot.groupNumber, assignedCount: slot.assignedCount,
    capacity: slot.capacity, sessions: structuredClone(slot.sessions),
  })));
  const [added, setAdded] = useState([]);
  const [saving, setSaving] = useState(false);

  const patchSlot = (id, patch) => setSlots((current) => current.map((slot) => (slot._id === id ? { ...slot, ...patch } : slot)));
  const patchAdded = (index, patch) => setAdded((current) => current.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)));
  const removeAdded = (index) => setAdded((current) => current.filter((_, i) => i !== index));
  // Deleting is immediate; the other groups keep any unsaved edits.
  async function deleteSaved(slot) {
    const original = offering.slots.find((item) => item._id === slot._id) ?? slot;
    if (await onDeleteSlot(offering, original)) setSlots((current) => current.filter((item) => item._id !== slot._id));
  }
  const types = [...new Set([...(requirements.data?.slotTypes.map(({ type }) => type) ?? []),
    ...offering.slots.map((slot) => slot.type)])];

  function addGroup(type) {
    const template = offering.slots.find((slot) => slot.type === type);
    const required = requirements.data?.slotTypes.find((slot) => slot.type === type);
    const used = [...offering.slots, ...added].filter((slot) => slot.type === type).map((slot) => slot.groupNumber);
    setAdded((current) => [...current, { type, groupNumber: Math.max(0, ...used) + 1, capacity: template?.capacity ?? '',
      sessions: Array.from({ length: required?.sessions ?? template.sessions.length }, blankSession) }]);
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    const original = new Map(offering.slots.map((slot) => [slot._id, slot]));
    const changed = slots.filter((slot) => {
      const before = original.get(slot._id);
      return Number(slot.capacity) !== before.capacity || JSON.stringify(slot.sessions) !== JSON.stringify(before.sessions);
    });
    const names = instructors.split(',').map((name) => name.trim()).filter(Boolean);
    const groups = choices.filter((group) => eligible.includes(groupKey(group))).map(({ major, semester }) => ({ major, semester }));
    const detailsChanged = JSON.stringify(names) !== JSON.stringify(offering.instructors)
      || JSON.stringify(groups.map(groupKey).sort()) !== JSON.stringify(offering.eligibleGroups.map(groupKey).sort());

    const ok = await onSave(offering, {
      details: detailsChanged ? { instructors: names, eligibleGroups: groups } : null,
      slotUpdates: changed.map((slot) => ({ slotId: slot._id, body: { capacity: Number(slot.capacity), sessions: slot.sessions } })),
      newSlots: added.map((slot) => ({ ...slot, capacity: Number(slot.capacity) })),
    });
    setSaving(false);
    if (ok) onCancel();
  }

  const renderSlot = (slot, onChange, isNew, onRemove) => (
    <div className="slot-card" key={isNew ? `new-${slot.type}-${slot.groupNumber}` : slot._id}>
      <div className="slot-card-heading">
        <strong>{capitalize(slot.type)} group {slot.groupNumber}{isNew ? ' (new)' : ''}</strong>
        <div className="slot-card-tools">
          {!isNew && <span className="text-muted">{slot.assignedCount} students assigned</span>}
          <button type="button" className="btn-danger btn-sm" disabled={saving} onClick={onRemove}
            aria-label={`${isNew ? 'Remove' : 'Delete'} ${slot.type} group ${slot.groupNumber}`}>{isNew ? 'Remove' : 'Delete group'}</button>
        </div>
      </div>
      <div className="edit-grid">
        {isNew && (
          <label className="form-group"><span className="data-label">Group number</span>
            <input className="form-input" type="number" min="1" required value={slot.groupNumber} onChange={(event) => onChange({ groupNumber: Number(event.target.value) })} />
          </label>
        )}
        <label className="form-group"><span className="data-label">Maximum capacity</span>
          <input className="form-input" type="number" min={isNew ? 1 : Math.max(1, slot.assignedCount)} required value={slot.capacity}
            onChange={(event) => onChange({ capacity: event.target.value })} />
        </label>
      </div>
      <SessionsEditor label={`${slot.type} group ${slot.groupNumber}`} sessions={slot.sessions} onChange={(sessions) => onChange({ sessions })} />
    </div>
  );

  return (
    <form className="offering-edit" onSubmit={submit}>
      <div className="offering-step-heading">
        <div><span className="data-label">Edit offering</span><h3>{offering.course.code} · {offering.term.academicYear}</h3></div>
        <button className="btn-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>

      <label className="form-group"><span className="data-label">Instructor(s)</span>
        <input className="form-input" value={instructors} onChange={(event) => setInstructors(event.target.value)} placeholder="e.g. Dr. Amr Talaat, Dr. Sara Nabil" />
      </label>
      <fieldset className="group-fieldset">
        <legend>Eligible major and semester groups</legend>
        {choices.map((group) => (
          <label className="check-option" key={groupKey(group)}>
            <input type="checkbox" checked={eligible.includes(groupKey(group))}
              onChange={(event) => setEligible((current) => (event.target.checked
                ? [...current, groupKey(group)] : current.filter((item) => item !== groupKey(group))))} />
            {group.major} · semester {group.semester}
          </label>
        ))}
      </fieldset>

      {types.map((type) => (
        <section className="slot-group" key={type}>
          <h4>{capitalize(type)} groups</h4>
          {slots.filter((slot) => slot.type === type).map((slot) => renderSlot(slot, (patch) => patchSlot(slot._id, patch), false, () => deleteSaved(slot)))}
          {added.map((slot, index) => (slot.type === type ? renderSlot(slot, (patch) => patchAdded(index, patch), true, () => removeAdded(index)) : null))}
          <button type="button" className="add-group-button" disabled={saving}
            onClick={() => addGroup(type)}><Icon name="plus" size={18} />Add another {type} group</button>
        </section>
      ))}

      {requirements.loading && <LoadingState label="Loading required group types…" rows={2} />}
      {requirements.error && <div className="alert-error" role="alert">{requirements.error}
        <button type="button" className="btn-ghost btn-sm" onClick={requirements.reload}>Try again</button></div>}

      <p className="text-muted">Deleting a saved group takes effect straight away. Seats already assigned are never reset by an edit.</p>
      <button className="btn-primary offering-save" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save offering'}</button>
    </form>
  );
}
