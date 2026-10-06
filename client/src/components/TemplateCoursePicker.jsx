function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function TemplateCoursePicker({ offerings, entries, onToggle, onSlotChange }) {
  return <div className="template-course-list">
    {offerings.map((offering) => {
      const entry = entries.find((item) => item.offering === offering._id);
      const usable = offering.requiredSlotTypes.length > 0 && offering.requiredSlotTypes.every((type) =>
        offering.slots.some((slot) => slot.type === type && slot.sessions.length > 0));
      return <article className="template-course" key={offering._id}>
        <label className="template-course-toggle">
          <input type="checkbox" checked={Boolean(entry)} disabled={!usable}
            onChange={() => onToggle(offering._id)} />
          <span><strong>{offering.course.code}</strong> · {offering.course.name}</span>
          <span className="badge badge-cloud">{offering.course.creditHours} hours</span>
        </label>
        {!usable && <p className="template-muted">Required groups are missing. Ask an Administrator to complete this offering.</p>}
        {entry && <div className="template-slot-grid">
          {offering.requiredSlotTypes.map((type) => <label className="form-group" key={type}>
            <span className="form-label">{offering.course.code} {type} group</span>
            <select className="form-input" required value={entry[`${type}Slot`] ?? ''}
              onChange={(event) => onSlotChange(offering._id, type, event.target.value)}>
              <option value="">Choose {type} group</option>
              {offering.slots.filter((slot) => slot.type === type && slot.sessions.length > 0).map((slot) =>
                <option value={slot._id} key={slot._id}>
                  Group {slot.groupNumber} · {slot.sessions.map((session) =>
                    `${session.day} ${timeLabel(session.startMinute)}–${timeLabel(session.endMinute)} (${session.room})`).join('; ')}
                  {' · '}{slot.remainingCapacity} seats available
                </option>)}
            </select>
          </label>)}
        </div>}
      </article>;
    })}
  </div>;
}
