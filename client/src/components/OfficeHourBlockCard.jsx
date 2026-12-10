import { useState } from 'react';
import { SlotMetroLine } from './SlotMetroLine.jsx';
import { BLOCK_REASONS, formatCampusDay, formatSlotRange, slotState } from '../utils/officeHoursFormat.js';

const isLink = (location) => /^https?:\/\//i.test(location);

// One published block on the advisor's page (#98): its line of slots and the tools to block or free them.
// Click a stop to select it, shift-click another stop to select the range between them. Booked stops show
// who booked and why instead of the tools.
export function OfficeHourBlockCard({ block, now, busy, onSetStatus, onDelete }) {
  const [anchor, setAnchor] = useState(null);
  const [end, setEnd] = useState(null);

  const stops = block.slots.map((slot) => {
    const state = slotState(slot, now);
    return { ...slot, state, clickable: state !== 'past', detail: slot.booking?.studentName ?? undefined };
  });
  const index = (id) => stops.findIndex((stop) => stop.id === id);
  const anchorStop = stops[index(anchor)] ?? null;
  const [lo, hi] = anchorStop ? [index(anchor), index(end ?? anchor)].sort((a, b) => a - b) : [-1, -1];
  const range = anchorStop ? stops.slice(lo, hi + 1) : [];
  const booked = anchorStop?.state === 'booked' ? anchorStop : null;

  function onStopClick(stop, event) {
    if (event.shiftKey && anchorStop && anchorStop.state !== 'booked' && stop.state !== 'booked') { setEnd(stop.id); return; }
    const same = stop.id === anchor && !end;
    setAnchor(same ? null : stop.id);
    setEnd(null);
  }
  async function apply(status, reason) {
    const done = await onSetStatus(range[0].id, { status, reason, toSlot: range.length > 1 ? range[range.length - 1].id : undefined });
    if (done) { setAnchor(null); setEnd(null); }
  }

  const bookings = block.slots.filter((slot) => slot.status === 'booked').length;
  return <section className="card office-hours-block" aria-labelledby={`block-${block.id}`}>
    <header className="office-hours-block-header">
      <div>
        <h2 id={`block-${block.id}`}>{formatCampusDay(block.date)}</h2>
        <p className="text-muted">
          {block.startTime}–{block.endTime} · {block.slotLengthMinutes}-minute slots · {isLink(block.location)
            ? <a href={block.location} target="_blank" rel="noreferrer">Meeting link</a> : block.location}
          {' · '}{bookings} booked
        </p>
      </div>
      <button type="button" className="btn-ghost btn-sm" disabled={busy || bookings > 0} onClick={() => onDelete(block)}
        title={bookings ? 'Cancel the bookings first' : undefined}>Delete</button>
    </header>
    <SlotMetroLine stops={stops} selected={range.map((stop) => stop.id)} onStopClick={onStopClick}
      label={`Office hours on ${formatCampusDay(block.date)}`} />
    {booked && <div className="office-hours-toolbar" role="status">
      <strong>{formatSlotRange(booked.startsAt, booked.endsAt)}</strong>
      <span>Booked by {booked.booking.studentName}: “{booked.booking.topic}”</span>
    </div>}
    {anchorStop && !booked && <div className="office-hours-toolbar">
      <strong>{range.length === 1 ? formatSlotRange(range[0].startsAt, range[0].endsAt)
        : `${range.length} slots, ${formatSlotRange(range[0].startsAt, range[range.length - 1].endsAt)}`}</strong>
      <span className="form-hint">Mark as</span>
      {BLOCK_REASONS.map((reason) => <button key={reason.value} type="button" className="btn-ghost btn-sm" disabled={busy}
        onClick={() => apply('blocked', reason.value)}>{reason.label}</button>)}
      <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => apply('free')}>Free</button>
      <span className="form-hint">Shift-click another stop to select a range.</span>
    </div>}
  </section>;
}
