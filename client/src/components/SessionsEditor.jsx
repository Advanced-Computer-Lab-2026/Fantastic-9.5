import { WEEK_DAYS, blankSession, capitalize, minutesFromTime, timeLabel } from '../utils/scheduleFormat.js';

// Weekly meetings of one group: day, start and end time, room.
export function SessionsEditor({ sessions, onChange, label }) {
  const update = (index, patch) => onChange(sessions.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  return (
    <div className="sessions-editor">
      {sessions.map((session, index) => (
        <div className="session-row" key={index}>
          <label className="form-group"><span className="form-label">Day</span>
            <select className="form-input" value={session.day} onChange={(event) => update(index, { day: event.target.value })}>
              {WEEK_DAYS.map((day) => <option key={day} value={day}>{capitalize(day)}</option>)}
            </select>
          </label>
          <label className="form-group"><span className="form-label">Start</span>
            <input className="form-input" type="time" required value={session.startMinute === null ? '' : timeLabel(session.startMinute)}
              onInput={(event) => update(index, { startMinute: minutesFromTime(event.target.value) })} />
          </label>
          <label className="form-group"><span className="form-label">End</span>
            <input className="form-input" type="time" required value={session.endMinute === null ? '' : timeLabel(session.endMinute)}
              onInput={(event) => update(index, { endMinute: minutesFromTime(event.target.value) })} />
          </label>
          <label className="form-group"><span className="form-label">Room</span>
            <input className="form-input" required value={session.room} maxLength={40} placeholder="e.g. C3.201" onChange={(event) => update(index, { room: event.target.value })} />
          </label>
          {sessions.length > 1 && (
            <button type="button" className="btn-danger btn-sm" aria-label={`Remove session ${index + 1} of ${label}`}
              onClick={() => onChange(sessions.filter((_, i) => i !== index))}>Remove</button>
          )}
        </div>
      ))}
      <div className="form-actions"><button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...sessions, blankSession()])}>
        Add session to {capitalize(label)}
      </button></div>
    </div>
  );
}
