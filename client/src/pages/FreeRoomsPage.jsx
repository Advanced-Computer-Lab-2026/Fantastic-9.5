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
  nextFreePeriod,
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

function roomStatusSummary(room, day, first, last, periods, regularPeriods) {
  const isFree = freeInPeriods(room, day, first, last);
  if (isFree) {
    const until = freeStreak(room, day, first, periods.length);
    if (first === 1 && until === periods.length) return { isFree: true, text: 'Free all day' };
    const endTime = timeLabel(periods[until - 1][1]);
    return {
      isFree: true,
      text: until === periods.length
        ? `Free from P${first} (${timeLabel(periods[first - 1][0])}+)`
        : `Free until ${endTime} (P${until})`,
    };
  }
  const span = last - first + 1;
  const nextRegular = nextFreePeriod(room, day, first + 1, regularPeriods, span);
  if (nextRegular) {
    return { isFree: false, text: `Busy · next free ${timeLabel(periods[nextRegular - 1][0])} (P${nextRegular})` };
  }
  const nextLate = nextFreePeriod(room, day, first + 1, periods.length, span);
  if (nextLate) {
    return { isFree: false, text: `Busy · free after hours at ${timeLabel(periods[nextLate - 1][0])} (P${nextLate})` };
  }
  return { isFree: false, text: 'Busy for the rest of the day' };
}

function RoomFinder({ rooms, periods, regularPeriods, date, loading, onDateChange, onResetToToday, onInspectSelection }) {
  const [initialNow] = useState(cairoDateTime);
  const initialWeekday = weekdayForDate(date);
  const initialPeriod = currentPeriodFor(periods, minutesFromTime(initialNow.time), regularPeriods).period;
  const [tab, setTab] = useState('find');
  const [day, setDay] = useState(WEEK_DAYS.includes(initialWeekday) ? initialWeekday : 'saturday');
  const [first, setFirst] = useState(initialPeriod);
  const [last, setLast] = useState(initialPeriod);
  const [building, setBuilding] = useState('');
  const [includeBusy, setIncludeBusy] = useState(false);
  const [name, setName] = useState('');
  const { query, setQuery, results: searchedRooms } = useInstantSearch(rooms, roomSearchFields);

  const selected = rooms.find((room) => room.name === name);
  const buildings = [...new Set(rooms.map((room) => buildingOf(room.name)))].sort(buildingComparator);
  const options = periods.map(([start, end], i) => ({
    value: i + 1,
    label: `P${i + 1} · ${timeLabel(start)}–${timeLabel(end)}${i + 1 > regularPeriods ? ' (After hours)' : ''}`,
  }));
  const matchingRooms = searchedRooms.filter((room) => !building || buildingOf(room.name) === building);
  const freeRooms = matchingRooms.filter((room) => freeInPeriods(room, day, first, last));
  const shownRooms = includeBusy ? matchingRooms : freeRooms;
  const selectedDateWeekday = weekdayForDate(date);
  const isFridayDate = selectedDateWeekday === 'friday';
  const hasFilters = Boolean(building || query.trim() || includeBusy);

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
    setIncludeBusy(false);
    setQuery('');
  }

  function clearFilters() {
    setBuilding('');
    setIncludeBusy(false);
    setQuery('');
  }

  const periodRangeLabel = first === last
    ? `P${first} (${timeLabel(periods[first - 1][0])}–${timeLabel(periods[first - 1][1])})`
    : `P${first}–P${last} (${timeLabel(periods[first - 1][0])}–${timeLabel(periods[last - 1][1])})`;

  return <div className="rooms-finder-stack">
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
          <div className="form-group">
            <label className="form-label" htmlFor="room-date">Term date</label>
            <input id="room-date" className="form-input" type="date" value={date}
              onChange={(event) => handleDateChange(event.target.value)} />
          </div>
        </div>
        <div className="rooms-filter-footer">
          <p className="rooms-status" role="status">
            <strong>{freeRooms.length}</strong> free {freeRooms.length === 1 ? 'room' : 'rooms'}
            {includeBusy && ` (${matchingRooms.length} shown)`}
            {' · '}{capitalize(day)} · {periodRangeLabel}
            {loading && ' · Updating…'}
          </p>
          <div className="rooms-status-actions">
            <button
              type="button"
              className="journey-pill journey-pill-outline rooms-toggle-pill"
              aria-pressed={includeBusy}
              onClick={() => setIncludeBusy((value) => !value)}
            >
              Include busy rooms
            </button>
            {hasFilters && <button type="button" className="link-button" onClick={clearFilters}>Clear filters</button>}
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

      {!shownRooms.length && <section className="card">
        <EmptyState title={matchingRooms.length ? 'No free rooms in this slot' : 'No matching rooms'}
          action={<div className="rooms-empty-actions">
            {!includeBusy && matchingRooms.length > 0 && (
              <button type="button" className="btn-primary" onClick={() => setIncludeBusy(true)}>
                Show {matchingRooms.length} busy {matchingRooms.length === 1 ? 'room' : 'rooms'} &amp; next openings
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={hasFilters ? clearFilters : handleUseCurrentTime}>
              {hasFilters ? 'Clear filters' : 'Use current time'}
            </button>
          </div>}>
          {matchingRooms.length
            ? `All ${matchingRooms.length} matching ${matchingRooms.length === 1 ? 'room is' : 'rooms are'} scheduled during ${periodRangeLabel} on ${capitalize(day)}. Show busy rooms to see when they open next.`
            : 'No rooms match your search or building filter. Try clearing filters or checking another period.'}
        </EmptyState>
      </section>}

      {buildings.map((value) => {
        const group = shownRooms.filter((room) => buildingOf(room.name) === value);
        if (!group.length) return null;
        const freeInGroup = group.filter((room) => freeInPeriods(room, day, first, last)).length;
        return <section className="card" key={value}>
          <div className="rooms-building-head">
            <h2>{buildingLabel(value)}</h2>
            <span className={`badge ${freeInGroup ? 'badge-mint' : 'badge-cloud'}`}>
              {freeInGroup} of {group.length} free
            </span>
          </div>
          <div className="room-grid">
            {group.map((room) => {
              const summary = roomStatusSummary(room, day, first, last, periods, regularPeriods);
              return (
                <a
                  className={`room-tile${summary.isFree ? '' : ' is-busy'}`}
                  key={room.name}
                  href={`#freeRooms/${encodeURIComponent(room.name)}`}
                  onClick={() => onInspectSelection({ day, first, last })}
                >
                  <div className="room-tile-top">
                    <strong className="room-tile-name">{room.name}</strong>
                    <span className={`badge ${summary.isFree ? 'badge-mint' : 'badge-cloud'}`}>
                      {summary.isFree ? 'Free' : 'Busy'}
                    </span>
                  </div>
                  <span className="room-tile-meta">{summary.text}</span>
                </a>
              );
            })}
          </div>
        </section>;
      })}
    </> : <>
      <section className="card rooms-schedule-picker">
        <div className="rooms-picker-row">
          <div className="form-group">
            <label className="form-label" htmlFor="room-name">Room name</label>
            <Select
              id="room-name"
              searchable
              value={name}
              onChange={setName}
              placeholder="Search for a room"
              options={[
                { value: '', label: 'Browse all rooms by building' },
                ...rooms.map((room) => {
                  const summary = roomStatusSummary(room, day, first, last, periods, regularPeriods);
                  return {
                    value: room.name,
                    label: room.name,
                    description: `${buildingLabel(buildingOf(room.name))} · ${summary.text}`,
                  };
                }),
              ]}
            />
          </div>
          {selected && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => setName('')}>
              All rooms
            </button>
          )}
        </div>
      </section>
      {selected ? (
        <RoomTimetable
          room={selected}
          periods={periods}
          regularPeriods={regularPeriods}
          buildingName={buildingLabel(buildingOf(selected.name))}
          highlightDay={day}
          highlightFirst={first}
          highlightLast={last}
          showTitle
        />
      ) : (
        <section className="card">
          <div className="rooms-building-head">
            <h2>Browse by building</h2>
            <span className="badge badge-cloud">{rooms.length} rooms · {capitalize(day)} P{first}</span>
          </div>
          <div className="rooms-browse-groups">
            {buildings.map((value) => {
              const group = rooms.filter((room) => buildingOf(room.name) === value);
              return (
                <div className="rooms-browse-group" key={value}>
                  <h3>{buildingLabel(value)}</h3>
                  <div className="room-grid">
                    {group.map((room) => {
                      const summary = roomStatusSummary(room, day, first, last, periods, regularPeriods);
                      return (
                        <button
                          type="button"
                          className={`room-tile${summary.isFree ? '' : ' is-busy'}`}
                          key={room.name}
                          onClick={() => setName(room.name)}
                        >
                          <div className="room-tile-top">
                            <strong className="room-tile-name">{room.name}</strong>
                            <span className={`badge ${summary.isFree ? 'badge-mint' : 'badge-cloud'}`}>
                              {summary.isFree ? 'Free' : 'Busy'}
                            </span>
                          </div>
                          <span className="room-tile-meta">{summary.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>}
  </div>;
}

export function FreeRoomsPage() {
  const detail = useDetailRoute('freeRooms');
  const { date, setDate, resetToToday, data, shown, error, loading, refresh } = useFreeRooms();
  const [selection, setSelection] = useState(null);
  const activeData = data ?? shown;
  const termsText = termSummaryLabel(activeData?.terms);
  const requestedRoom = detail.id;
  const detailRoom = requestedRoom && activeData?.rooms
    ? activeData.rooms.find((room) => room.name.toUpperCase() === requestedRoom.toUpperCase())
    : null;

  const subtitle = detailRoom
    ? `${buildingLabel(buildingOf(detailRoom.name))}${termsText ? ` · ${termsText}` : ''}`
    : termsText
      ? `${termsText} · Scheduled class timetable (rooms may be locked or in use for unscheduled activities)`
      : 'Current teaching timetable. Rooms may be locked or in use for unscheduled activities.';

  const headerActions = detailRoom ? (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => window.print()}>Print schedule</button>
      <IconButton icon="refresh" label="Refresh room timetable" busy={loading} onClick={refresh} />
    </>
  ) : (
    <IconButton icon="refresh" label="Refresh room timetable" busy={loading} onClick={refresh} />
  );

  return <div className="page rooms-page"><Navbar /><main className="page-main">
    <div className="journey-head">
      {requestedRoom
        ? <BackLink variant="icon" label="free rooms" onClick={detail.close} />
        : <BackLink variant="icon" />}
      <PageHeader
        className="no-print"
        title={detailRoom ? `Room ${detailRoom.name}` : 'Free rooms'}
        subtitle={subtitle}
        actions={headerActions}
      />
    </div>
    {loading && !activeData && <section className="card"><LoadingState label="Loading campus timetable…" rows={4} /></section>}
    {error && <section className="card rooms-state">
      <p role="alert" className="alert-error">{error}</p>
      <button type="button" className="btn-primary" onClick={refresh}>Try again</button>
    </section>}
    {!error && activeData && (activeData.rooms.length ? <>
      {requestedRoom && (detailRoom ? (
        <RoomTimetable
          room={detailRoom}
          periods={activeData.periods}
          regularPeriods={activeData.regularPeriods ?? 5}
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
          rooms={activeData.rooms}
          periods={activeData.periods}
          regularPeriods={activeData.regularPeriods ?? 5}
          date={date}
          loading={loading}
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
          {activeData.status === 'outside-teaching-period'
            ? `There is no active teaching period on ${date}. Choose a date within a teaching term to inspect room availability.`
            : 'No rooms appear in published offerings for the selected teaching period.'}
        </EmptyState>
      </section>
    ))}
  </main></div>;
}
