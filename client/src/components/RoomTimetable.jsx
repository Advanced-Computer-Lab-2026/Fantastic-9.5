import { WEEK_DAYS, capitalize, timeLabel } from '../utils/scheduleFormat.js';
import { freeInPeriods, roomScheduleStats } from '../utils/roomAvailability.js';
import { Icon } from './Icon.jsx';

const days = WEEK_DAYS.map((value) => ({ value, label: capitalize(value) }));

export function RoomTimetable({
  room,
  periods,
  regularPeriods = 5,
  buildingName = '',
  highlightDay = '',
  highlightFirst = 0,
  highlightLast = 0,
  showTitle = false,
}) {
  const stats = roomScheduleStats(room, WEEK_DAYS, periods.length, regularPeriods, highlightDay);
  const hasHighlight = Boolean(highlightDay && highlightFirst >= 1 && highlightLast >= highlightFirst);
  const rangeFree = hasHighlight && freeInPeriods(room, highlightDay, highlightFirst, highlightLast);
  const rangeLabel = hasHighlight
    ? (highlightFirst === highlightLast ? `P${highlightFirst}` : `P${highlightFirst}–P${highlightLast}`)
    : '';

  return (
    <div className="rooms-detail">
      <header className="card rooms-detail-head">
        {showTitle && (
          <div className="rooms-detail-title-row">
            <div>
              {buildingName && <p className="record-eyebrow">{buildingName}</p>}
              <h2 className="record-title">{room.name}</h2>
            </div>
            <button type="button" className="btn-ghost btn-sm no-print" onClick={() => window.print()}>
              Print schedule
            </button>
          </div>
        )}
        <ul className="rooms-stats" aria-label="Room availability summary">
          <li className="is-free">
            <Icon name="clock" size={16} />
            <span><strong>{stats.freeRegular} / {stats.totalRegular}</strong> regular periods free this week</span>
          </li>
          {highlightDay && (
            <li className="is-neutral">
              <Icon name="calendar" size={16} />
              <span><strong>{stats.dayFreeRegular} / {regularPeriods}</strong> regular free on {capitalize(highlightDay)}</span>
            </li>
          )}
          {hasHighlight && (
            <li className={rangeFree ? 'is-selected-free' : 'is-selected-busy'}>
              <Icon name={rangeFree ? 'check' : 'alert'} size={16} />
              <span>
                {rangeFree ? 'Free' : 'Busy'} for {capitalize(highlightDay)} {rangeLabel}
              </span>
            </li>
          )}
        </ul>
      </header>

      <section className="card rooms-timetable-card" aria-label={`Weekly schedule for ${room.name}`}>
        <div className="rooms-timetable-head">
          <div>
            <h3>Weekly availability</h3>
            <p className="text-muted">
              Saturday–Thursday · Periods 1–{regularPeriods} are regular teaching hours;
              Periods {regularPeriods + 1}–{periods.length} are after hours.
            </p>
          </div>
          <ul className="rooms-legend" aria-label="Schedule legend">
            <li><span className="badge badge-mint">Free</span> Scheduled open</li>
            <li><span className="badge badge-cloud">Busy</span> Class scheduled</li>
            {hasHighlight && <li><span className="rooms-legend-swatch" aria-hidden="true" /> Selected slot</li>}
          </ul>
        </div>

        <div className="data-table-wrap">
          <table className="data-table rooms-timetable">
            <caption className="visually-hidden">Weekly room availability by teaching period</caption>
            <thead>
              <tr>
                <th>Day</th>
                {periods.map(([start, end], index) => {
                  const period = index + 1;
                  const afterHours = period > regularPeriods;
                  return (
                    <th key={start} className={afterHours ? 'is-after-hours' : undefined}>
                      <span className="rooms-period-code">P{period}</span>
                      <span className="rooms-period-time">{timeLabel(start)}–{timeLabel(end)}</span>
                      {afterHours && <span className="rooms-period-tag">After hours</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {days.map(({ value, label }) => (
                <tr key={value} className={value === highlightDay ? 'is-selected-day' : undefined}>
                  <th scope="row" className="rooms-day-cell">{label}</th>
                  {periods.map(([start, end], index) => {
                    const period = index + 1;
                    const free = freeInPeriods(room, value, period, period);
                    const isSelectedCell = hasHighlight
                      && value === highlightDay
                      && period >= highlightFirst
                      && period <= highlightLast;
                    const afterHours = period > regularPeriods;
                    const cellClasses = [
                      isSelectedCell && 'is-selected-cell',
                      afterHours && 'is-after-hours',
                    ].filter(Boolean).join(' ') || undefined;
                    return (
                      <td
                        key={start}
                        className={cellClasses}
                        data-label={`P${period} (${timeLabel(start)}–${timeLabel(end)})${afterHours ? ' · After hours' : ''}`}
                      >
                        <span className={`badge ${free ? 'badge-mint' : 'badge-cloud'}${isSelectedCell ? ' is-highlighted' : ''}`}>
                          {free ? 'Free' : 'Busy'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
