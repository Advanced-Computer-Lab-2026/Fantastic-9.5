import './AdvisingWork.css';
import { useState } from 'react';
import { SlotChangePreview } from './SlotChangePreview.jsx';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { Select } from './Select.jsx';
import { FieldError } from './FieldError.jsx';
import { invalidProps } from '../utils/fieldErrors.js';
import { LoadingState } from './LoadingState.jsx';
import { Icon } from './Icon.jsx';

const NOTE_ERROR_ID = 'slot-change-note-error';

export function SlotChangeForm({ courses }) {
  const [slot, select] = useState('');
  const [alternative, chooseAlternative] = useState('');
  const [note, setNote] = useState('');
  const { act, busy, notice, error } = useAdvisingWork(null);
  const options = courses.flatMap(course => course.groups.map(group => ({
    offering: course.offering, currentSlot: group.id, slotType: group.type, code: course.code,
    label: `${course.code} · ${capitalize(group.type)} group ${group.groupNumber}`,
  })));
  const selected = options.find(option => option.currentSlot === slot);
  const preview = useAdvisingWork(selected
    ? ['me/slot-preview', selected.offering, selected.slotType, selected.currentSlot].join('/') : null);
  const proposed = preview.data?.alternatives.find(item => item.id === alternative);
  const groupNote = proposed ? `Preferred group: ${proposed.group}.` : '';
  const preferenceNote = [groupNote, note.trim()].filter(Boolean).join(' ');

  async function submit(event) {
    event.preventDefault();
    if (busy || !selected || preferenceNote.length > 500 || (alternative && !proposed)) return;
    const { offering, currentSlot, slotType } = selected;
    if (await act('me/slot-requests', 'POST', { offering, currentSlot, slotType, preferenceNote },
      'Request submitted. Your current slot stays assigned until approval.')) {
      select('');
      chooseAlternative('');
      setNote('');
    }
  }

  return <form className="card advising-work slot-change-form no-print" onSubmit={submit}>
    <h2>Request a slot change</h2>
    <label className="form-group"><span className="form-label">Current slot</span>
      <Select required value={slot} disabled={busy} placeholder="Select a slot"
        onChange={value => { select(value); chooseAlternative(''); }}
        options={options.map(option => ({ value: option.currentSlot, label: option.label }))} />
    </label>
    {selected && (preview.data ? <>
      {preview.data.alternatives.length ? <label className="form-group"><span className="form-label">Preferred replacement (optional)</span>
        <Select value={alternative} disabled={busy} onChange={chooseAlternative}
          options={[{ value: '', label: 'No group preference' }, ...preview.data.alternatives.map(item => ({ value: item.id,
            label: `Group ${item.group} · ${item.remaining} seats left${item.clashes.length ? ' · Timetable clash' : ''}` }))]} />
      </label> : <div className="slot-no-alternatives" role="status">
        <Icon name="alert" size={20} />
        <div>
          <p className="slot-no-alternatives-title">No other {selected.slotType} groups for {selected.code}</p>
          <p>There is no other {selected.slotType} group to switch to this term. You can still submit a request and
            explain what you need in the note; staff decide whether a change is possible.</p>
        </div>
      </div>}
      <SlotChangePreview comparison={preview.data} proposed={proposed} />
    </> : preview.error ? <div className="alert-error" role="alert">{preview.error}{' '}
      <button type="button" className="btn-ghost btn-sm" onClick={preview.refresh}>Try again</button></div>
      : <LoadingState label="Loading the slot preview…" rows={2} />)}
    <label className="form-group"><span className="form-label">Preference note (optional)</span>
      <input className="form-input" maxLength={500} value={note} onChange={event => setNote(event.target.value)}
        {...invalidProps(NOTE_ERROR_ID, preferenceNote.length > 500)} />
      <FieldError id={NOTE_ERROR_ID}>{preferenceNote.length > 500 ? 'Shorten your note so it fits with the group preference in 500 characters.' : ''}</FieldError>
    </label>
    {proposed && <p className="form-hint">Group {proposed.group} is included in your preference. Staff select the final replacement.</p>}
    {error && <p className="alert-error" role="alert">{error}</p>}
    {notice && <p className="alert-success" role="status">{notice}</p>}
    <div className="form-actions">
      <a href="#slotRequests" className="btn-ghost">View my requests</a>
      <button className="btn-primary" disabled={busy || !slot || preferenceNote.length > 500 || Boolean(alternative && !proposed)}>
        {busy ? 'Submitting…' : 'Submit request'}
      </button>
    </div>
  </form>;
}
