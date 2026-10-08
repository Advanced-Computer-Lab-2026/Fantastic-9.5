function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

// Saturday–Thursday grid of meetings ({ key, day, startMinute, endMinute, room, code, name, type, groupNumber }).
// Days without meetings show `emptyDayLabel`; `markDaysOff` styles them as days off.
export function WeekCalendar({ meetings, weekDays, emptyDayLabel = 'No sessions', markDaysOff = false }) {
  return <div className="template-week">{weekDays.map((day) => {
    const daily = meetings.filter((meeting) => meeting.day === day).sort((a, b) => a.startMinute - b.startMinute);
    const dayOff = markDaysOff && daily.length === 0;
    return <div className={`template-day${dayOff ? ' week-day-off' : ''}`} key={day}>
      <h3>{day}{dayOff && <span className="badge badge-butter">Day off</span>}</h3>
      {daily.length === 0 ? <span className="template-muted">{emptyDayLabel}</span> : daily.map((meeting) =>
        <div className="template-meeting" key={meeting.key}>
          <strong>{meeting.code}</strong><span>{meeting.name}</span>
          <span>{meeting.type} · Group {meeting.groupNumber}</span>
          <span>{timeLabel(meeting.startMinute)}–{timeLabel(meeting.endMinute)} · {meeting.room}</span>
        </div>)}
    </div>;
  })}</div>;
}
