import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Select } from '../components/Select.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { useFreeRooms } from '../hooks/useFreeRooms.js';
import { minutesFromTime, timeLabel } from '../utils/scheduleFormat.js';
import { cairoDateTime, nextOpening } from '../utils/roomAvailability.js';

const tabs = [{ id: 'available', label: 'Available rooms' }, { id: 'all', label: 'All rooms' }];
const durations = [15, 30, 45, 60, 90, 120].map(value => ({ value, label: value + ' minutes' }));
const roomFields = item => [item.room];
const unavailable = {
  'non-teaching-day': 'Friday is outside the teaching week. Choose a date from Saturday to Thursday.',
  'outside-teaching-period': 'Choose a date within a scheduled teaching period.',
};

export function FreeRoomsPage() {
  const [when, setWhen] = useState(cairoDateTime);
  const [duration, setDuration] = useState(30);
  const [tab, setTab] = useState('available');
  const { data, error, loading, refresh } = useFreeRooms(when.date);
  const start = minutesFromTime(when.time);
  const valid = start != null && start + duration <= 1440;
  const { query, setQuery, results } = useInstantSearch(data?.rooms ?? [], roomFields);
  const rooms = results.map(item => ({ ...item, next: nextOpening(item.openings, start, duration) }))
    .filter(item => tab === 'all' || item.next?.from === start);

  return <div className="page"><Navbar /><main className="page-main"><BackLink />
    <PageHeader title="Free rooms" subtitle="Find gaps in the published class timetable. Building access and unscheduled use can vary." />
    <section className="card" aria-label="Room search">
      <div className="form-grid">
        <label className="form-label">Date<input className="form-input" type="date" value={when.date}
          onChange={event => setWhen({ ...when, date: event.target.value })} /></label>
        <label className="form-label">Start time (Cairo)<input className="form-input" type="time" value={when.time}
          onChange={event => setWhen({ ...when, time: event.target.value })} /></label>
        <div><label className="form-label" htmlFor="room-duration">Time needed</label>
          <Select id="room-duration" value={duration} options={durations} onChange={setDuration} /></div>
        <InstantSearch label="Room or building" value={query} onChange={setQuery} placeholder="e.g. C3" />
      </div>
      <button className="btn-ghost" type="button" onClick={() => { setWhen(cairoDateTime()); refresh(); }}>Use current time</button>
    </section>
    {!when.date && <p role="status">Choose a date to see room availability.</p>}
    {!valid && <p className="alert-error" role="alert">Choose a start time and duration that fit within one day.</p>}
    {loading && <LoadingState label="Loading room timetable…" />}
    {error && <div className="card"><p className="alert-error" role="alert">{error}</p>
      <button className="btn-ghost" onClick={refresh}>Try again</button></div>}
    {data && valid && (unavailable[data.status] || !data.rooms.length
      ? <EmptyState title="No timetable coverage">{unavailable[data.status] || 'No rooms appear in published offerings for this teaching period.'}</EmptyState>
      : <section aria-label="Room availability">
        <SectionTabs tabs={tabs} active={tab} onChange={setTab} label="Room results" />
        <p role="status">{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} · {when.time}–{timeLabel(start + duration)}</p>
        {rooms.length === 0 ? <EmptyState title="No matching rooms">
          Try a different time or room name, or open All rooms to check later openings.
        </EmptyState> : <div className="data-table-wrap"><table className="data-table">
          <caption className="visually-hidden">Room openings for {when.date} in Cairo time</caption>
          <thead><tr><th>Room</th><th>Availability for {duration} minutes</th><th>Daily timetable</th></tr></thead>
          <tbody>{rooms.map(({ room, openings, next }) => <tr key={room}>
            <td data-label="Room"><strong>{room}</strong></td>
            <td data-label="Availability">{next?.from === start ? 'Free until ' + timeLabel(next.until)
              : next ? 'Next opening at ' + timeLabel(next.from) : 'No later opening fits'}</td>
            <td data-label="Daily timetable"><details><summary>View openings</summary>
              {openings.length ? <ul>{openings.map(window => <li key={window.startMinute}>
                {timeLabel(window.startMinute)}–{timeLabel(window.endMinute)}</li>)}</ul> : <p>No openings on this date.</p>}
            </details></td>
          </tr>)}</tbody>
        </table></div>}
      </section>)}
  </main></div>;
}
