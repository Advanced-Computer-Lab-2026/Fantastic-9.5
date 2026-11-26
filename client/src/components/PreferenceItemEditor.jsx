import { Select } from './Select.jsx';
const labels = { preferredDay: 'Preferred day', avoidedDay: 'Avoided day', dayOff: 'Desired day off',
  preferredTimeRange: 'Preferred time range', avoidedTimeRange: 'Avoided time range', preferredGroup: 'Preferred course group' };

export function PreferenceItemEditor({ item, index, count, options, onChange, onMove, onRemove }) {
  const time = item.kind.endsWith('TimeRange');
  const group = item.kind === 'preferredGroup';
  const offering = options.offerings.find((record) => record.course._id === item.course);
  return <li className="preference-item">
    <div className="preference-item-heading"><strong>Priority {index + 1}</strong>
      <div className="preference-row-actions">
        <button type="button" className="btn-quick" aria-label={`Move preference ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}>↑ Up</button>
        <button type="button" className="btn-quick" aria-label={`Move preference ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}>↓ Down</button>
        <button type="button" className="btn-ghost" aria-label={`Remove preference ${index + 1}`} onClick={onRemove}>Remove</button>
      </div>
    </div>
    <div className="preference-fields">
      <label className="form-group"><span className="form-label">Preference {index + 1} type</span>
        <Select value={item.kind} onChange={(kind) => onChange({ kind, day: options.weekDays[0] })}
          options={options.kinds.map((kind) => ({ value: kind, label: labels[kind] }))} />
      </label>
      {!group && <label className="form-group"><span className="form-label">Preference {index + 1} day</span>
        <Select value={item.day} onChange={(day) => onChange({ day })}
          options={[...(time ? [{ value: '', label: 'All teaching days' }] : []),
            ...options.weekDays.map((day) => ({ value: day, label: day[0].toUpperCase() + day.slice(1) }))]} />
      </label>}
      {time && <>
        <label className="form-group"><span className="form-label">Preference {index + 1} start time</span>
          <input className="form-input" type="text" inputMode="numeric" placeholder="HH:MM" value={item.startTime} required
            onChange={(event) => onChange({ startTime: event.target.value })} />
        </label>
        <label className="form-group"><span className="form-label">Preference {index + 1} end time</span>
          <input className="form-input" type="text" inputMode="numeric" placeholder="HH:MM" value={item.endTime} required
            onChange={(event) => onChange({ endTime: event.target.value })} />
        </label>
      </>}
      {group && <>
        <label className="form-group"><span className="form-label">Preference {index + 1} course</span>
          <Select value={item.course} required onChange={(course) => onChange({ course, groupNumber: '' })} placeholder="Choose a published course"
            options={[...(item.course && !offering ? [{ value: item.course, label: 'Unavailable course — change or remove' }] : []),
              ...options.offerings.map((record) => ({ value: record.course._id, label: `${record.course.code} · ${record.course.name}` }))]} />
        </label>
        <label className="form-group"><span className="form-label">Preference {index + 1} group</span>
          <Select value={item.groupNumber} required onChange={(groupNumber) => onChange({ groupNumber: String(groupNumber) })} placeholder="Choose group"
            options={[...(item.groupNumber && !offering?.groups.includes(Number(item.groupNumber)) ? [{ value: item.groupNumber, label: `Group ${item.groupNumber} — unavailable` }] : []),
              ...(offering?.groups ?? []).map((number) => ({ value: String(number), label: `Group ${number}` }))]} />
        </label>
      </>}
    </div>
    {time && <p className="preference-muted">Use 24-hour times (HH:MM); 24:00 is allowed as the end of the day.</p>}
    {group && !options.offerings.length && <p className="preference-muted">No published course groups are available for your major in this term.</p>}
  </li>;
}
