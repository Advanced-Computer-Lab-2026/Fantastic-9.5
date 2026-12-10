import { useEffect, useId, useRef, useState } from 'react';
import { bookingInviteUrl } from '../api/officeHoursApi.js';
import { formatCampusDay, formatSlotRange } from '../utils/officeHoursFormat.js';

const TOPIC_MAX = 200;
const isLink = (location) => /^https?:\/\//i.test(location);

function Where({ location }) {
  return isLink(location) ? <a href={location} target="_blank" rel="noreferrer">Meeting link</a> : location;
}

export function BookingForm({ slot, advisorName, date, location, busy, error, onBook, onCancel }) {
  const id = useId();
  const [topic, setTopic] = useState('');
  const trimmed = topic.trim();
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className="confirm-dialog booking-dialog" aria-labelledby={`${id}-title`}
    onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}>
    <h2 id={`${id}-title`}>Book office hours</h2>
    <form className="booking-form" aria-label="Book this slot" onSubmit={(event) => { event.preventDefault(); onBook(slot, trimmed); }}>
      <div className="booking-inline-when">
        <strong>{formatSlotRange(slot.startsAt, slot.endsAt)}</strong>
        <span>{formatCampusDay(date)}</span>
        <span>{advisorName} · <Where location={location} /></span>
      </div>
      <div className="booking-inline-topic">
        <label htmlFor={`${id}-topic`}>What do you want to discuss?</label>
        <textarea id={`${id}-topic`} className="form-input" required minLength={3} maxLength={TOPIC_MAX} value={topic} rows={2}
          placeholder="What do you want to discuss? e.g. electives for next term" aria-describedby={`${id}-hint`}
          onChange={(event) => setTopic(event.target.value)} autoFocus />
        <span id={`${id}-hint`} className="form-hint">{trimmed.length}/{TOPIC_MAX} · your advisor sees this</span>
        {error && <span className="field-error" role="alert">{error}</span>}
      </div>
      <div className="booking-inline-actions">
        <button type="submit" className="btn-primary" disabled={busy || trimmed.length < 3}>{busy ? 'Booking…' : 'Book slot'}</button>
        <button type="button" className="link-button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  </dialog>;
}

// The confirmation after booking: a slim success bar with the calendar invite.
export function BookingDone({ booked, onDismiss, onShowBookings }) {
  return <div className="booking-done" role="status">
    <span className="booking-done-mark" aria-hidden="true">✓</span>
    <span className="booking-done-text">
      <strong>Booked {formatSlotRange(booked.startsAt, booked.endsAt)}, {formatCampusDay(booked.date)}</strong>
      <span>with {booked.advisorName} · <Where location={booked.location} /> · “{booked.topic}”</span>
    </span>
    <a className="btn-ghost btn-sm" href={bookingInviteUrl(booked.id)} download>Download .ics</a>
    <button type="button" className="btn-ghost btn-sm" onClick={onShowBookings}>My bookings</button>
    <button type="button" className="link-button" onClick={onDismiss}>Dismiss</button>
  </div>;
}
