import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Select } from '../components/Select.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icon.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { RoomTimetable } from '../components/RoomTimetable.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useFreeRooms } from '../hooks/useFreeRooms.js';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { WEEK_DAYS, capitalize, timeLabel, minutesFromTime } from '../utils/scheduleFormat.js';
import {
  buildingComparator,
  buildingOf,
  cairoDateTime,
  currentPeriodFor,
  freeInPeriods,
  freeStreak,
} from '../utils/roomAvailability.js';
import './FreeRoomsPage.css';

const tabs = [{ id: 'find', label: 'Find free rooms' }, { id: 'week', label: 'Check room schedule' }];
const days = WEEK_DAYS.map((value) => ({ value, label: capitalize(value) }));
const buildingLabel = (value) => (value === 'H' ? 'Lecture halls (H)' : value === 'Other' ? 'Other rooms' : `Building ${value}`);
const roomSearchFields = (room) => [room.name, buildingLabel(buildingOf(room.name))];
const weekdayForDate = (isoDate) => new Date(`${isoDate}T12:00:00Z`)
  .toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  .toLowerCase();

function termSummaryLabel(terms) {
  if (!terms?.length) return null;
  const labels = terms
    .filter((term) => term.season && term.academicYear)
    .map((term) => `${capitalize(term.season)} ${term.academicYear}`);
  return labels.length ? labels.join(' · ') : null;
}

function freeUntilLabel(room, day, first, periods) {
  const until = freeStreak(room, day, first, periods.length);
  if (!until) return '';
  if (first === 1 && until === periods.length) return 'Free all day';
  const endTime = timeLabel(periods[until - 1][1]);
  return until === periods.length ? `Free from P${first} (${timeLabel(periods[first - 1][0])}+)` : `Free until ${endTime} (P${until})`;
}

function RoomFinder({ rooms, periods, regularPeriods, date, onDateChange, onResetToToday, onInspectSelection }) {
  const [initialNow] = useState(cairoDateTime);
  const initialWeekday = weekdayForDate(date);
  const initialPeriod = currentPeriodFor(periods, minutesFromTime(initialNow.time), regularPeriods).period;
  const [tab, setTab] = useState('find');
  const [day, setDay] = useState(WEEK_DAYS.includes(initialWeekday) ? initialWeekday : 'saturday');
  const [first, setFirst] = useState(initialPeriod);
  const [last, setLast] = useState(initialPeriod);
  const [building, setBuilding] = useState('');
  const [name, setName] = useState('');
  const { query, setQuery, results: searchedRooms } = useInstantSearch(rooms, roomSearchFields);

  const selected = rooms.find((room) => room.name === name);
  const buildings = [...new Set(rooms.map((room) => buildingOf(room.name)))].sort(buildingComparator);
  const options = periods.map(([start, end], i) => ({
    value: i + 1,
    label: `P${i + 1} · ${timeLabel(start)}–${timeLabel(end)}${i + 1 > regularPeriods ? ' (After hours)' : ''}`,
  }));
  const freeRooms = searchedRooms.filter((room) => (!building || buildingOf(room.name) === building)
    && freeInPeriods(room, day, first, last));
  const selectedDateWeekday = weekdayForDate(date);
  const isFridayDate = selectedDateWeekday === 'friday';
  const hasFilters = Boolean(building || query.trim());

  function handleDateChange(nextDate) {
    if (!nextDate) return;
    onDateChange(nextDate);
    const nextDay = weekdayForDate(nextDate);
    if (WEEK_DAYS.includes(nextDay)) setDay(nextDay);
  }

  function handleStartPeriodChange(value) {
    setFirst(value);
    if (last < value) setLast(value);
  }

  function handleUseCurrentTime() {
    const freshNow = cairoDateTime();
    const today = onResetToToday();
    const todayWeekday = weekdayForDate(today);
    const current = currentPeriodFor(periods, minutesFromTime(freshNow.time), regularPeriods);
    setDay(WEEK_DAYS.includes(todayWeekday) ? todayWeekday : 'saturday');
    setFirst(current.period);
    setLast(current.period);
    setBuilding('');
    setQuery('');
  }

  function clearSearchAndBuilding() {
    setBuilding('');
    setQuery('');
  }

  const periodRangeLabel = first === last
    ? `P${first} (${timeLabel(periods[first - 1][0])}–${timeLabel(periods[first - 1][1])})`
    : `P${first}–P${last} (${timeLabel(periods[first - 1][0])}–${timeLabel(periods[last - 1][1])})`;

  return <>
    <SectionTabs tabs={tabs} active={tab} onChange={setTab} label="Campus room tools" />
    {tab === 'find' ? <>
      <section className="card rooms-filters" aria-label="Room filters">
        <div className="rooms-filter-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="room-search">Search rooms</label>
            <div className="rooms-search-field">
              <Icon name="search" size={16} />
              <input id="room-search" className="form-input" type="search" value={query}
                placeholder="e.g. C3.201 or H1" autoComplete="off" spellCheck="false"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape' && query) setQuery(''); }} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="room-date">Teaching date</label>
            <input id="room-date" className="form-input" type="date" value={date}
              onChange={(event) => handleDateChange(event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="room-day">Weekday</label>
            <Select id="room-day" value={day} onChange={setDay} options={days} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="building">Building</label>
            <Select id="building" value={building} onChange={setBuilding}
              options={[{ value: '', label: 'All buildings' }, ...buildings.map((value) => ({ value, label: buildingLabel(value) }))]} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="period-from">Start period</label>
            <Select id="period-from" value={first} onChange={handleStartPeriodChange} options={options} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="period-to">End period</label>
            <Select id="period-to" value={last} onChange={setLast}
              options={options.filter((option) => option.value >= first)} />
          </div>
        </div>
        <div className="rooms-filter-footer">
          <p className="rooms-status" role="status">
            <strong>{freeRooms.length}</strong> free {freeRooms.length === 1 ? 'room' : 'rooms'} · {capitalize(day)} · {periodRangeLabel}
          </p>
          <div className="rooms-status-actions">
            {hasFilters && <button type="button" className="link-button" onClick={clearSearchAndBuilding}>Clear search &amp; building</button>}
            <button type="button" className="btn-ghost btn-sm" onClick={handleUseCurrentTime}>Use current time</button>
          </div>
        </div>
      </section>

      {isFridayDate && <p className="rooms-notice" role="status">
        <Icon name="alert" size={18} />
        <span>{date} is a Friday (non-teaching day). Showing {capitalize(day)}’s timetable.</span>
      </p>}
      {last > regularPeriods && <p className="rooms-notice" role="status">
        <Icon name="alert" size={18} />
        <span>Periods {regularPeriods + 1}–{periods.length} are after hours. Check building access before going.</span>
      </p>}

      {!freeRooms.length && <section className="card">
        <EmptyState title="No free rooms"
          action={<button type="button" className="btn-ghost" onClick={hasFilters ? clearSearchAndBuilding : handleUseCurrentTime}>
            {hasFilters ? 'Clear search & building' : 'Use current time'}
          </button>}>
          No rooms match your selected building, weekday, and period range. Try widening your search or picking another period.
        </EmptyState>
      </section>}

      {buildings.map((value) => {
        const group = freeRooms.filter((room) => buildingOf(room.name) === value);
        return group.length > 0 && <section className="card" key={value}>
          <div className="rooms-building-head">
            <h2>{buildingLabel(value)}</h2>
            <span className="badge badge-cloud">{group.length} free</span>
          </div>
          <div className="room-grid">
            {group.map((room) => (
              <a
                className="room-tile"
                key={room.name}
                href={`#freeRooms/${encodeURIComponent(room.name)}`}
                onClick={() => onInspectSelection({ day, first, last })}
              >
                <strong className="room-tile-name">{room.name}</strong>
                <span className="room-tile-meta">{freeUntilLabel(room, day, first, periods)}</span>
              </a>
            ))}
          </div>
        </section>;
      })}
    </> : <>
      <section className="card">
        <div className="form-group">
          <label className="form-label" htmlFor="room-name">Room name</label>
          <Select id="room-name" searchable value={name} onChange={setName} placeholder="Search for a room"
            options={rooms.map((room) => ({ value: room.name, label: room.name, description: buildingLabel(buildingOf(room.name)) }))} />
        </div>
      </section>
      {selected ? (
        <RoomTimetable
          room={selected}
          periods={periods}
          regularPeriods={regularPeriods}
          buildingName={buildingLabel(buildingOf(selected.name))}
        />
      ) : (
        <section className="card">
          <div className="rooms-building-head">
            <h2>Browse by building</h2>
            <span className="badge badge-cloud">{rooms.length} rooms</span>
          </div>
          <div className="rooms-browse-groups">
            {buildings.map((value) => {
              const group = rooms.filter((room) => buildingOf(room.name) === value);
              return (
                <div className="rooms-browse-group" key={value}>
                  <h3>{buildingLabel(value)}</h3>
                  <div className="rooms-chip-row">
                    {group.map((room) => (
                      <button type="button" className="btn-ghost btn-sm" key={room.name} onClick={() => setName(room.name)}>
                        {room.name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>}
  </>;
}

export function FreeRoomsPage() {
  const detail = useDetailRoute('freeRooms');
  const { date, setDate, resetToToday, data, loading, error, refresh } = useFreeRooms();
  const [selection, setSelection] = useState(null);
  const termsText = termSummaryLabel(data?.terms);
  const subtitle = termsText
    ? `${termsText} · Scheduled class timetable (rooms may be locked or in use for unscheduled activities)`
    : 'Current teaching timetable. Rooms may be locked or in use for unscheduled activities.';

  const requestedRoom = detail.id;
  const detailRoom = requestedRoom && data?.rooms
    ? data.rooms.find((room) => room.name.toUpperCase() === requestedRoom.toUpperCase())
    : null;

  return <div className="page rooms-page"><Navbar /><main className="page-main">
    {requestedRoom ? <BackLink label="free rooms" onClick={detail.close} /> : <BackLink />}
    <PageHeader
      className="no-print"
      title={detailRoom ? `Room ${detailRoom.name}` : 'Free rooms'}
      subtitle={subtitle}
      actions={<IconButton icon="refresh" label="Refresh room timetable" busy={loading} onClick={refresh} />}
    />
    {loading && <section className="card"><LoadingState label="Loading campus timetable…" rows={4} /></section>}
    {error && <section className="card rooms-state">
      <p role="alert" className="alert-error">{error}</p>
      <button type="button" className="btn-primary" onClick={refresh}>Try again</button>
    </section>}
    {!loading && !error && data && (data.rooms.length ? <>
      {requestedRoom && (detailRoom ? (
        <RoomTimetable
          room={detailRoom}
          periods={data.periods}
          regularPeriods={data.regularPeriods ?? 5}
          buildingName={buildingLabel(buildingOf(detailRoom.name))}
          highlightDay={selection?.day ?? ''}
          highlightFirst={selection?.first ?? 0}
          highlightLast={selection?.last ?? 0}
        />
      ) : (
        <section className="card">
          <EmptyState
            title={`Room “${requestedRoom}” not found`}
            action={<button type="button" className="btn-ghost" onClick={detail.close}>Back to free rooms</button>}
          >
            This room does not appear in published offerings for {date}. Return to the finder to browse available rooms.
          </EmptyState>
        </section>
      ))}
      <div hidden={Boolean(requestedRoom)}>
        <RoomFinder
          rooms={data.rooms}
          periods={data.periods}
          regularPeriods={data.regularPeriods ?? 5}
          date={date}
          onDateChange={setDate}
          onResetToToday={resetToToday}
          onInspectSelection={setSelection}
        />
      </div>
    </> : (
      <section className="card">
        <EmptyState title="No timetable coverage" action={
          <div className="rooms-empty-controls">
            <div className="form-group">
              <label className="form-label" htmlFor="empty-room-date">Check another date</label>
              <input id="empty-room-date" className="form-input" type="date" value={date}
                onChange={(event) => event.target.value && setDate(event.target.value)} />
            </div>
            <button type="button" className="btn-ghost" onClick={resetToToday}>Use today</button>
          </div>
        }>
          {data.status === 'outside-teaching-period'
            ? `There is no active teaching period on ${date}. Choose a date within a teaching term to inspect room availability.`
            : 'No rooms appear in published offerings for the selected teaching period.'}
        </EmptyState>
      </section>
    ))}
  </main></div>;
}
