import { useEffect, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { cancelMyBooking, inviteUrl, listMyBookings } from '../api/officeHoursBookingsApi.js';
import { getCalendarStatusApi } from '../api/calendarApi.js';

const cairoTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short',
});

// A user's office-hours bookings (#98), split into Upcoming and Past, with the .ics download and cancel.
// Used in the My bookings tab (students) and the Bookings tab (advisors) of the Office hours pages.
// A change of `version` reloads the list (e.g. after the student books a slot); `onChanged` runs after a cancel.
export function MyBookings({ role, version = 0, onChanged }) {
  const [tab, setTab] = useState('upcoming');
  const [bookings, setBookings] = useState(null);
  const [revision, setRevision] = useState(0);
  const [calendar, setCalendar] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const controller = new AbortController();
    listMyBookings(controller.signal).then(setBookings).catch((e) => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [revision, version]);

  useEffect(() => {
    const controller = new AbortController();
    getCalendarStatusApi(controller.signal).then(setCalendar).catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [role]);

  async function confirm(accepted) {
    const row = selected;
    setSelected(null);
    if (!accepted || !row) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await cancelMyBooking(row);
      setNotice('Booking cancelled.');
      onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setRevision((n) => n + 1);
    }
  }

  const all = bookings ? [...bookings.upcoming, ...bookings.past] : [];
  const upcomingCount = all.filter((row) => Date.parse(row.startsAt) > now).length;
  const rows = bookings && all
    .filter((row) => (Date.parse(row.startsAt) > now) === (tab === 'upcoming'))
    .sort((a, b) => (Date.parse(a.startsAt) - Date.parse(b.startsAt)) * (tab === 'upcoming' ? 1 : -1));

  return <div className="my-bookings">
    <div className="office-hours-days" role="group" aria-label="Booking period">
      {[['upcoming', `Upcoming${bookings ? ` (${upcomingCount})` : ''}`], ['past', 'Past']].map(([id, label]) =>
        <button key={id} type="button" aria-pressed={tab === id} className={`office-hours-day${tab === id ? ' is-active' : ''}`}
          onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {error && <p className="alert-error" role="alert">{error} <button type="button" className="link-button"
      onClick={() => { setError(''); setRevision((n) => n + 1); }}>Retry</button></p>}
    {notice && <p className="alert-success" role="status">{notice}</p>}
    {!rows && !error && <p className="text-muted" role="status">Loading bookings…</p>}
    {rows?.length === 0 && <p className="text-muted">No {tab} bookings.</p>}
    {rows?.map((row) => <article className="card" key={row.id}>
      <h2>{row.otherParty}</h2>
      <p>{cairoTime.formatRange(new Date(row.startsAt), new Date(row.endsAt))} (Cairo)</p>
      <p>{/^https?:\/\//i.test(row.location) ? <a href={row.location}>{row.location}</a> : row.location}</p>
      <p>{row.topic}</p>
      {row.calendarAdded && <p>Added to Google Calendar</p>}
      {!row.calendarAdded && calendar && <p>{!calendar.available ? 'Google Calendar is unavailable. Use the .ics invite.'
        : calendar.connected ? 'Google Calendar has not confirmed this event.'
        : <a href="#calendar">Connect calendar for future bookings</a>}</p>}
      <div className="form-actions">
        <a className="btn-ghost btn-sm" href={inviteUrl(row.id)} download>Download .ics</a>
        {tab === 'upcoming' && <button type="button" className="btn-danger btn-sm" disabled={busy} onClick={() => setSelected(row)}>Cancel booking</button>}
      </div>
    </article>)}
    <ConfirmDialog options={selected && { title: 'Cancel this booking?', message: selected.topic,
      confirmLabel: 'Cancel booking', cancelLabel: 'Keep booking', destructive: true }} onResult={confirm} />
  </div>;
}
