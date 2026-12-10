import { useId, useState } from 'react';
import { bookingInviteUrl } from '../api/officeHoursApi.js';
import { formatCampusDay, formatSlotRange } from '../utils/officeHoursFormat.js';

const TOPIC_MAX = 200;
const isLink = (location) => /^https?:\/\//i.test(location);

function Where({ location }) {
  return isLink(location) ? <a href={location} target="_blank" rel="noreferrer">Meeting link</a> : location;
}

// The side panel next to the student's grid (#98): a hint until a free chip is chosen, then the booking form,
// then the confirmation with the calendar invite. Remount it (key) per slot to clear the topic.
export function BookingPanel({ slot, advisorName, date, location, booked, busy, error, onBook, onDismiss }) {
  const id = useId();
  const [topic, setTopic] = useState('');
  const trimmed = topic.trim();

  if (booked) {
    return <aside className="booking-panel booking-panel-done" aria-live="polite">
      <h3>Booked</h3>
      <p className="booking-panel-time">{formatSlotRange(booked.startsAt, booked.endsAt)}</p>
      <p>{formatCampusDay(booked.date)}<br />with {booked.advisorName} · <Where location={booked.location} /></p>
      <p className="text-muted">“{booked.topic}”</p>
      <a className="btn-ghost btn-sm" href={bookingInviteUrl(booked.id)} download>Download .ics</a>
      <button type="button" className="link-button" onClick={onDismiss}>Book another</button>
    </aside>;
  }
  if (!slot) {
    return <aside className="booking-panel booking-panel-empty">
      <h3>Choose a free slot</h3>
      <p className="text-muted">Free slots have an outline. Pick one to book it with {advisorName}.</p>
    </aside>;
  }
  return <aside className="booking-panel">
    <form onSubmit={(event) => { event.preventDefault(); onBook(slot, trimmed); }}>
      <p className="booking-panel-time">{formatSlotRange(slot.startsAt, slot.endsAt)}</p>
      <p className="text-muted">{formatCampusDay(date)}<br />with {advisorName} · <Where location={location} /></p>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-topic`}>What do you want to discuss?</label>
        <textarea id={`${id}-topic`} className="form-input" required minLength={3} maxLength={TOPIC_MAX} value={topic}
          placeholder="Electives for next term" aria-describedby={`${id}-hint`} onChange={(event) => setTopic(event.target.value)} />
        <span id={`${id}-hint`} className="form-hint">{trimmed.length}/{TOPIC_MAX} · your advisor sees this</span>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button type="submit" className="btn-primary booking-panel-submit" disabled={busy || trimmed.length < 3}>
        {busy ? 'Booking…' : 'Book slot'}</button>
    </form>
  </aside>;
}
