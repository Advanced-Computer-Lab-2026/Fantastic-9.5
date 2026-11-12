import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { searchSummary } from '../utils/search.js';
import { InstantSearch } from './InstantSearch.jsx';

const COURSE_NOUN = { singular: 'course', plural: 'courses' };
const offeringFields = (offering) => [offering.course.code, offering.course.name];

function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

// Searching only hides rows: a course that is already selected keeps its groups while hidden.
export function TemplateCoursePicker({ offerings, entries, onToggle, onSlotChange }) {
  const { query, setQuery, results } = useInstantSearch(offerings, offeringFields);
  return <>
    <InstantSearch className="template-course-search" label="Search courses" placeholder="Course code or title, e.g. CSEN 503"
      value={query} onChange={setQuery}
      summary={`${searchSummary(query, results.length, offerings.length, COURSE_NOUN)} · ${entries.length} selected`} />
    {results.length === 0 && <p className="template-muted">No course matches “{query.trim()}”.</p>}
    <div className="template-course-list">
    {results.map((offering) => {
      const entry = entries.find((item) => item.offering === offering._id);
      const usable = offering.isAvailable !== false && offering.requiredSlotTypes.length > 0 && offering.requiredSlotTypes.every((type) =>
        offering.slots.some((slot) => slot.type === type && slot.sessions.length > 0));
      return <article className="template-course" key={offering._id}>
        <label className="template-course-toggle">
          <input type="checkbox" checked={Boolean(entry)} disabled={!usable && !entry}
            onChange={() => onToggle(offering._id)} />
          <span><strong>{offering.course.code}</strong> · {offering.course.name}</span>
          <span className="badge badge-cloud">{offering.course.creditHours} hours</span>
        </label>
        {!usable && <p className="template-muted">{offering.isAvailable === false
          ? 'This offering is no longer available for this group. Remove it and choose a published eligible course.'
          : 'Required groups are missing. Remove this course or ask an Administrator to complete its offering.'}</p>}
        {entry && Object.keys(entry).some((key) => key.endsWith('Slot') && !offering.requiredSlotTypes.includes(key.slice(0, -4)))
          && <p className="template-muted">The required session types have changed. Remove and reselect this course to choose its current groups.</p>}
        {entry && <div className="template-slot-grid">
          {offering.requiredSlotTypes.map((type) => <label className="form-group" key={type}>
            <span className="form-label">{offering.course.code} {type} group</span>
            <select className="form-input" required value={entry[`${type}Slot`] ?? ''}
              onChange={(event) => onSlotChange(offering._id, type, event.target.value)}>
              <option value="">Choose {type} group</option>
              {entry[`${type}Slot`] && !offering.slots.some((slot) => slot._id === entry[`${type}Slot`] && slot.type === type && slot.sessions.length)
                && <option value={entry[`${type}Slot`]} disabled>Previously selected group is unavailable</option>}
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
    </div>
  </>;
}
