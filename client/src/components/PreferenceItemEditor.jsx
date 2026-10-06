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
        <select className="form-input" value={item.kind} onChange={(event) => onChange({ kind: event.target.value, day: options.weekDays[0] })}>
          {options.kinds.map((kind) => <option key={kind} value={kind}>{labels[kind]}</option>)}
        </select>
      </label>
      {!group && <label className="form-group"><span className="form-label">Preference {index + 1} day</span>
        <select className="form-input" value={item.day} onChange={(event) => onChange({ day: event.target.value })}>
          {time && <option value="">All teaching days</option>}
          {options.weekDays.map((day) => <option key={day} value={day}>{day[0].toUpperCase() + day.slice(1)}</option>)}
        </select>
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
          <select className="form-input" value={item.course} required onChange={(event) => onChange({ course: event.target.value, groupNumber: '' })}>
            <option value="">Choose a published course</option>
            {item.course && !offering && <option value={item.course}>Unavailable course — change or remove</option>}
            {options.offerings.map((record) => <option key={record.course._id} value={record.course._id}>{record.course.code} · {record.course.name}</option>)}
          </select>
        </label>
        <label className="form-group"><span className="form-label">Preference {index + 1} group</span>
          <select className="form-input" value={item.groupNumber} required onChange={(event) => onChange({ groupNumber: event.target.value })}>
            <option value="">Choose group</option>
            {item.groupNumber && !offering?.groups.includes(Number(item.groupNumber)) && <option value={item.groupNumber}>Group {item.groupNumber} — unavailable</option>}
            {(offering?.groups ?? []).map((number) => <option key={number} value={number}>Group {number}</option>)}
          </select>
        </label>
      </>}
    </div>
    {time && <p className="preference-muted">Use 24-hour times (HH:MM); 24:00 is allowed as the end of the day.</p>}
    {group && !options.offerings.length && <p className="preference-muted">No published course groups are available for your major in this term.</p>}
  </li>;
}
