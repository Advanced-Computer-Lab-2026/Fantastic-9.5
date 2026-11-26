import { capitalize, timeLabel } from '../utils/scheduleFormat.js';
import './WeekCalendar.css';

const HOUR_HEIGHT = 60; // px per hour in the timetable
const DEFAULT_START_HOUR = 8;
const DEFAULT_END_HOUR = 17;

// Gives overlapping meetings of one day side-by-side lanes so a clash stays readable.
function layoutDay(meetings) {
  const sorted = [...meetings].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const laneEnds = [];
  const placed = sorted.map((meeting) => {
    let lane = laneEnds.findIndex((end) => end <= meeting.startMinute);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = meeting.endMinute;
    return { meeting, lane };
  });
  // A meeting's width depends on the largest group of meetings it overlaps with.
  return placed.map((item) => {
    const overlapping = placed.filter(({ meeting }) => meeting.startMinute < item.meeting.endMinute
      && meeting.endMinute > item.meeting.startMinute);
    const lanes = Math.max(...overlapping.map(({ lane }) => lane)) + 1;
    return { ...item, lanes };
  });
}

// Saturday–Thursday timetable: days across, hours down, each meeting a block at its time
// ({ key, day, startMinute, endMinute, room, code, name, type, groupNumber }).
// `emptyDayLabel` labels days without meetings; `markDaysOff` shades them as days off.
export function WeekCalendar({ meetings, weekDays, emptyDayLabel = 'No sessions', markDaysOff = false, scrollLabel }) {
  const startHour = meetings.length
    ? Math.floor(Math.min(...meetings.map((m) => m.startMinute)) / 60) : DEFAULT_START_HOUR;
  const endHour = meetings.length
    ? Math.max(startHour + 1, Math.ceil(Math.max(...meetings.map((m) => m.endMinute)) / 60)) : DEFAULT_END_HOUR;
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);
  const bodyHeight = hours.length * HOUR_HEIGHT;
  const toPx = (minute) => ((minute - startHour * 60) / 60) * HOUR_HEIGHT;

  return (
    <div className="timetable-scroll" tabIndex={scrollLabel ? 0 : undefined}
      role={scrollLabel ? 'region' : undefined} aria-label={scrollLabel}>
      <div className="timetable" style={{ '--days': weekDays.length }}>
        <div className="timetable-corner" aria-hidden="true" />
        {weekDays.map((day) => {
          const dayOff = markDaysOff && !meetings.some((meeting) => meeting.day === day);
          return (
            <div key={day} className={`timetable-head${dayOff ? ' is-day-off' : ''}`}>
              {capitalize(day)}
              {dayOff && <span className="badge badge-butter">Day off</span>}
            </div>
          );
        })}

        <div className="timetable-hours" style={{ height: bodyHeight }} aria-hidden="true">
          {hours.map((hour) => (
            <span key={hour} style={{ top: (hour - startHour) * HOUR_HEIGHT }}>{timeLabel(hour * 60)}</span>
          ))}
        </div>
        {weekDays.map((day) => {
          const daily = meetings.filter((meeting) => meeting.day === day);
          const dayOff = markDaysOff && daily.length === 0;
          return (
            <div key={day} className={`timetable-day${dayOff ? ' is-day-off' : ''}`}
              style={{ height: bodyHeight, '--hour-height': `${HOUR_HEIGHT}px` }}>
              {daily.length === 0 && <span className="timetable-empty">{emptyDayLabel}</span>}
              {layoutDay(daily).map(({ meeting, lane, lanes }) => (
                <div key={meeting.key}
                  className={`timetable-block type-${String(meeting.type).toLowerCase()}${meeting.change ? ` slot-${meeting.change}` : ''}${meeting.conflict ? ' slot-conflict' : ''}`}
                  style={{
                    top: toPx(meeting.startMinute),
                    height: Math.max(toPx(meeting.endMinute) - toPx(meeting.startMinute), 28),
                    left: `calc(${(lane / lanes) * 100}% + 2px)`,
                    width: `calc(${100 / lanes}% - 4px)`,
                  }}
                  title={`${meeting.code} ${meeting.name} · ${meeting.type} group ${meeting.groupNumber} · ${timeLabel(meeting.startMinute)}–${timeLabel(meeting.endMinute)} · ${meeting.room}`}>
                  <strong>{meeting.change ? (meeting.change === 'current' ? 'Current' : 'Proposed') : meeting.code}</strong>
                  <span>{meeting.type} · G{meeting.groupNumber}</span>
                  <span>{meeting.room}</span>
                  <span>{timeLabel(meeting.startMinute)}–{timeLabel(meeting.endMinute)}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
