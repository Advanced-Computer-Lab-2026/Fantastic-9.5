import { useId, useState } from 'react';
import { Select } from './Select.jsx';
import { campusToday } from '../utils/officeHoursFormat.js';

const LENGTHS = [10, 15, 20, 30, 45, 60].map((minutes) => ({ value: String(minutes), label: `${minutes} minutes` }));
const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

// The advisor's form for a new block of office hours (#98). `onPublish` gets the API body and resolves when saved.
export function PublishOfficeHoursForm({ busy, onPublish }) {
  const id = useId();
  const [date, setDate] = useState(campusToday());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [length, setLength] = useState('15');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');

  const count = startTime && endTime ? Math.max(0, Math.floor((minutes(endTime) - minutes(startTime)) / Number(length))) : 0;

  async function submit(event) {
    event.preventDefault();
    if (startTime >= endTime) { setError('The start time must be before the end time.'); return; }
    if (!count) { setError('The office hours are shorter than one slot.'); return; }
    setError('');
    const saved = await onPublish({ date, startTime, endTime, slotLengthMinutes: Number(length), location: location.trim() });
    if (saved) setLocation('');
  }

  return <form className="card office-hours-form" onSubmit={submit}>
    <h2>New office hours</h2>
    <div className="form-grid">
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-date`}>Day</label>
        <input id={`${id}-date`} className="form-input" type="date" required min={campusToday()} value={date}
          onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-from`}>From</label>
        <input id={`${id}-from`} className="form-input" type="time" required step={300} value={startTime}
          onChange={(event) => setStartTime(event.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-to`}>To</label>
        <input id={`${id}-to`} className="form-input" type="time" required step={300} value={endTime}
          onChange={(event) => setEndTime(event.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label" id={`${id}-length-label`}>Slot length</label>
        <Select aria-labelledby={`${id}-length-label`} value={length} options={LENGTHS} onChange={setLength} />
      </div>
      <div className="form-group office-hours-location">
        <label className="form-label" htmlFor={`${id}-location`}>Room or meeting link</label>
        <input id={`${id}-location`} className="form-input" type="text" required minLength={2} maxLength={200}
          placeholder="e.g. C7.204 or https://meet.google.com/…" value={location}
          onChange={(event) => setLocation(event.target.value)} />
      </div>
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="form-actions">
      <span className="form-hint">{count ? `${count} slot${count === 1 ? '' : 's'} of ${length} minutes, Cairo time` : 'No full slot fits these times'}</span>
      <button type="submit" className="btn-primary" disabled={busy || !count}>{busy ? 'Publishing…' : 'Publish'}</button>
    </div>
  </form>;
}
