import { useId, useState } from 'react';
import { Modal } from './Modal.jsx';
import { formatCampusDay, formatSlotRange } from '../utils/officeHoursFormat.js';

const TOPIC_MAX = 200;

// Confirms a booking for one free stop (#98): when, where, with whom, and the topic the advisor will see.
export function BookSlotModal({ slot, advisorName, date, location, busy, error, onBook, onClose }) {
  const id = useId();
  const [topic, setTopic] = useState('');
  const trimmed = topic.trim();

  return <Modal open={Boolean(slot)} title="Book office hours" busy={busy} onClose={onClose}>
    {slot && <form className="office-hours-booking-form" onSubmit={(event) => { event.preventDefault(); onBook(slot, trimmed); }}>
      <p><strong>{formatSlotRange(slot.startsAt, slot.endsAt)}</strong>, {formatCampusDay(date)}<br />
        with {advisorName} · {location}</p>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-topic`}>What do you want to discuss?</label>
        <textarea id={`${id}-topic`} className="form-input" required minLength={3} maxLength={TOPIC_MAX} value={topic}
          aria-describedby={`${id}-hint`} onChange={(event) => setTopic(event.target.value)} autoFocus />
        <span id={`${id}-hint`} className="form-hint">{trimmed.length}/{TOPIC_MAX} · your advisor sees this</span>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy || trimmed.length < 3}>{busy ? 'Booking…' : 'Book slot'}</button>
      </div>
    </form>}
  </Modal>;
}
