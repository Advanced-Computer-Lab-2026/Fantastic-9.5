import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Select } from '../components/Select.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { useFreeRooms } from '../hooks/useFreeRooms.js';
import { WEEK_DAYS, capitalize, timeLabel, minutesFromTime } from '../utils/scheduleFormat.js';
import { cairoDateTime, freeInPeriods, buildingOf } from '../utils/roomAvailability.js';

const tabs = [{ id: 'find', label: 'Find free rooms' }, { id: 'week', label: 'Check room schedule' }];
const days = WEEK_DAYS.map(value => ({ value, label: capitalize(value) }));
const buildingLabel = value => value === 'H' ? 'Lecture halls (H)' : value === 'Other' ? 'Other rooms' : 'Building ' + value;

function RoomTimetable({ room, periods }) {
  return <section><h2>Weekly schedule for {room.name}</h2>
    <div className="data-table-wrap"><table className="data-table">
      <caption className="visually-hidden">Weekly room availability by teaching period</caption>
      <thead><tr><th>Day</th>{periods.map(([start], i) => <th key={start}>P{i + 1}</th>)}</tr></thead>
      <tbody>{days.map(({ value, label }) => <tr key={value}><th scope="row">{label}</th>
        {periods.map(([start], i) => {
          const free = freeInPeriods(room, value, i + 1, i + 1);
          return <td key={start} data-label={'P' + (i + 1)}>
            <span className={'badge ' + (free ? 'badge-mint' : 'badge-cloud')}>{free ? 'Free' : 'Busy'}</span></td>;
        })}</tr>)}</tbody>
    </table></div></section>;
}

function RoomFinder({ rooms, periods, now }) {
  const weekday = new Date(now.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toLowerCase();
  const initialPeriod = Math.max(1, periods.filter(([start]) => start <= minutesFromTime(now.time)).length);
  const [tab, setTab] = useState('find');
  const [day, setDay] = useState(WEEK_DAYS.includes(weekday) ? weekday : 'saturday');
  const [first, setFirst] = useState(initialPeriod);
  const [last, setLast] = useState(initialPeriod);
  const [building, setBuilding] = useState('');
  const [name, setName] = useState('');
  const selected = rooms.find(room => room.name === name);
  const buildings = [...new Set(rooms.map(room => buildingOf(room.name)))].sort();
  const options = periods.map(([start, end], i) => ({ value: i + 1,
    label: 'P' + (i + 1) + ' · ' + timeLabel(start) + '–' + timeLabel(end) }));
  const freeRooms = rooms.filter(room => (!building || buildingOf(room.name) === building) && freeInPeriods(room, day, first, last));
  function showRoom(value) { setName(value); setTab('week'); }
  return <>
    <SectionTabs tabs={tabs} active={tab} onChange={setTab} label="Campus room tools" />
    {tab === 'find' ? <>
      <section className="card form-grid" aria-label="Room filters">
        <div><label className="form-label" htmlFor="room-day">Day</label><Select id="room-day" value={day} onChange={setDay} options={days} /></div>
        <div><label className="form-label" htmlFor="building">Building</label><Select id="building" value={building} onChange={setBuilding}
          options={[{ value: '', label: 'All buildings' }, ...buildings.map(value => ({ value, label: buildingLabel(value) }))]} /></div>
        <div><label className="form-label" htmlFor="period-from">Start period</label><Select id="period-from" value={first}
          onChange={value => { setFirst(value); setLast(value); }} options={options} /></div>
        <div><label className="form-label" htmlFor="period-to">End period</label><Select id="period-to" value={last} onChange={setLast}
          options={options.filter(option => option.value >= first)} /></div>
      </section>
      {last > 5 && <p>Periods 6–8 are after hours. Check building access before going.</p>}
      <p role="status">{freeRooms.length} free {freeRooms.length === 1 ? 'room' : 'rooms'} · {capitalize(day)} · {first === last ? 'P' + first : 'P' + first + '–P' + last}</p>
      {!freeRooms.length && <EmptyState title="No free rooms">Try another building, day or period.</EmptyState>}
      {buildings.map(value => {
        const group = freeRooms.filter(room => buildingOf(room.name) === value);
        return group.length > 0 && <section className="card" key={value}><h2>{buildingLabel(value)}</h2>
          <div className="form-actions">{group.map(room => <button type="button" className="btn-ghost btn-sm" key={room.name}
            onClick={() => showRoom(room.name)}>{room.name}</button>)}</div></section>;
      })}
    </> : <>
      <section className="card"><label className="form-label" htmlFor="room-name">Room name</label>
        <Select id="room-name" searchable value={name} onChange={setName} placeholder="Search for a room"
          options={rooms.map(room => ({ value: room.name, label: room.name }))} /></section>
      {selected && <RoomTimetable room={selected} periods={periods} />}
    </>}
  </>;
}

export function FreeRoomsPage() {
  const [now] = useState(cairoDateTime);
  const { data, loading, error, refresh } = useFreeRooms(now.date);
  return <div className="page"><Navbar /><main className="page-main"><BackLink />
    <PageHeader title="Free rooms" subtitle="Current teaching timetable. Rooms may be locked or in use for unscheduled activities." />
    {loading && <LoadingState label="Loading campus timetable…" />}
    {error && <section className="card"><p role="alert" className="alert-error">{error}</p><button className="btn-ghost" onClick={refresh}>Try again</button></section>}
    {data && (data.rooms.length ? <RoomFinder rooms={data.rooms} periods={data.periods} now={now} />
      : <EmptyState title="No timetable coverage">{data.status === 'outside-teaching-period'
        ? 'There is no current teaching period.' : 'No rooms appear in published offerings for the current teaching period.'}</EmptyState>)}
  </main></div>;
}
