import { WEEK_DAYS, blankSession, capitalize, minutesFromTime, timeLabel } from '../utils/scheduleFormat.js';
import { Icon } from './Icon.jsx';
import { Select } from './Select.jsx';

// Weekly meetings of one group: day, start and end time, room. Adding a session is a small link
// inside the group's card, so it never reads like the full-width "Add another group" below the cards.
export function SessionsEditor({ sessions, onChange, label }) {
  const update = (index, patch) => onChange(sessions.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  return (
    <div className="sessions-editor">
      <span className="sessions-editor-title">Weekly sessions</span>
      {sessions.map((session, index) => (
        <div className="session-row" key={index}>
          <label className="form-group"><span className="form-label">Day</span>
            <Select value={session.day} onChange={(day) => update(index, { day })}
              options={WEEK_DAYS.map((day) => ({ value: day, label: capitalize(day) }))} />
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
      <button type="button" className="add-session-button" aria-label={`Add a weekly session to ${label}`}
        onClick={() => onChange([...sessions, blankSession()])}>
        <Icon name="plus" size={16} />Add weekly session
      </button>
    </div>
  );
}
