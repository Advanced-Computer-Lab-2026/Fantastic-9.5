import './AdvisingWork.css';
import { useState } from 'react';
import { SlotChangePreview } from './SlotChangePreview.jsx';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';
import { capitalize } from '../utils/scheduleFormat.js';

export function SlotChangeForm({ courses }) {
  const [slot, select] = useState('');
  const [alternative, chooseAlternative] = useState('');
  const [note, setNote] = useState('');
  const { act, busy, notice, error } = useAdvisingWork(null);
  const options = courses.flatMap(course => course.groups.map(group => ({
    offering: course.offering, currentSlot: group.id, slotType: group.type,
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
    if (!selected || preferenceNote.length > 500 || (alternative && !proposed)) return;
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
      <select className="form-input" required value={slot} disabled={busy}
        onChange={event => { select(event.target.value); chooseAlternative(''); }}>
        <option value="">Select a slot</option>
        {options.map(option => <option key={option.currentSlot} value={option.currentSlot}>{option.label}</option>)}
      </select>
    </label>
    {selected && (preview.data ? <>
      {preview.data.alternatives.length ? <label className="form-group"><span className="form-label">Preferred replacement (optional)</span>
        <select className="form-input" value={alternative} disabled={busy}
          onChange={event => chooseAlternative(event.target.value)}>
          <option value="">No group preference</option>
          {preview.data.alternatives.map(item => <option key={item.id} value={item.id}>
            Group {item.group} · {item.remaining} seats left{item.clashes.length ? ' · Timetable clash' : ''}
          </option>)}
        </select>
      </label> : <p className="form-hint">There are no alternative groups to preview. You can still describe your preference.</p>}
      <SlotChangePreview comparison={preview.data} proposed={proposed} />
    </> : preview.error ? <div className="alert-error" role="alert">{preview.error}{' '}
      <button type="button" className="btn-ghost btn-sm" onClick={preview.refresh}>Try again</button></div>
      : <p role="status">Loading slot preview…</p>)}
    <label className="form-group"><span className="form-label">Preference note (optional)</span>
      <input className="form-input" maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
    </label>
    {proposed && <p className="form-hint">Group {proposed.group} is included in your preference. Staff select the final replacement.</p>}
    {preferenceNote.length > 500 && <p className="alert-error" role="alert">Shorten your note to fit the group preference within 500 characters.</p>}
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
