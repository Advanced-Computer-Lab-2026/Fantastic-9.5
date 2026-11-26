import { useEffect, useRef } from 'react';
import { WeekCalendar } from './WeekCalendar.jsx';
import { capitalize, dayList, timeLabel } from '../utils/scheduleFormat.js';

export function SwapScheduleSummary({ schedule, meetings }) {
  const totalMinutes = meetings.reduce((total, meeting) => total + meeting.endMinute - meeting.startMinute, 0);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return <p className="swap-list-summary">
    {hours} h{minutes ? ` ${minutes} min` : ''} weekly · {schedule.totalCreditHours} credit hours · Days off: {dayList(schedule.daysOff)}
  </p>;
}

export function SwapWeekPreview({ meetings, weekDays, range }) {
  const startMinute = range.startHour * 60;
  const duration = (range.endHour - range.startHour) * 60;
  return <div className="swap-week-preview" aria-hidden="true">
    <div className="swap-week-preview-days" style={{ '--swap-days': weekDays.length }}>
      {weekDays.map((day) => <div key={day} className="swap-week-preview-day">
        <span>{capitalize(day).slice(0, 3)}</span>
        <div className="swap-week-preview-track">
          {meetings.filter((meeting) => meeting.day === day).map((meeting) => <span
            key={meeting.key} className={`swap-preview-block type-${meeting.type}`}
            style={{ top: `${(meeting.startMinute - startMinute) / duration * 100}%`,
              height: `${(meeting.endMinute - meeting.startMinute) / duration * 100}%` }} />)}
        </div>
      </div>)}
    </div>
    <div className="swap-week-preview-hours">
      <span>{timeLabel(startMinute)}</span><span>{timeLabel(range.endHour * 60)}</span>
    </div>
  </div>;
}

function TimetableDetails({ label, schedule, meetings, weekDays, range }) {
  const ordered = [...meetings].sort((a, b) => weekDays.indexOf(a.day) - weekDays.indexOf(b.day)
    || a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  return <section className="swap-comparison-side" aria-label={label}>
    <h4>{label}</h4>
    <SwapScheduleSummary schedule={schedule} meetings={meetings} />
    <WeekCalendar meetings={meetings} weekDays={weekDays} range={range} scrollLabel={label} emptyDayLabel="No classes" markDaysOff />
    <details className="swap-comparison-details">
      <summary>List of sessions</summary>
      <ul>
        {ordered.map((meeting) => <li key={meeting.key}>
          <strong>{meeting.code} · {meeting.name}</strong>
          <span>{capitalize(meeting.day)} {timeLabel(meeting.startMinute)}–{timeLabel(meeting.endMinute)}
            {' · '}{capitalize(meeting.type)} group {meeting.groupNumber} · {meeting.room}</span>
        </li>)}
      </ul>
    </details>
  </section>;
}

export function SwapScheduleComparison({ id, current, destination, weekDays, range }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section id={id} className="swap-comparison" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} ref={heading} tabIndex={-1}>Compare weekly schedules</h3>
    <div className="swap-comparison-grid">
      <TimetableDetails label={`Your schedule · Group ${current.groupNumber ?? 'unavailable'}`}
        schedule={current.schedule} meetings={current.meetings} weekDays={weekDays} range={range} />
      <TimetableDetails label={`Destination schedule · Group ${destination.groupNumber ?? 'unavailable'}`}
        schedule={destination.schedule} meetings={destination.meetings} weekDays={weekDays} range={range} />
    </div>
  </section>;
}
