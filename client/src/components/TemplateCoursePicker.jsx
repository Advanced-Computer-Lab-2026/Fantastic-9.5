import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { capitalize, timeLabel } from '../utils/scheduleFormat.js';
import { Icon } from './Icon.jsx';
import { isUsable, usableSlots } from '../utils/templateSchedule.js';

const offeringFields = (offering) => [offering.course.code, offering.course.name];
const TYPE_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };

// Group options for one session type as a row of selectable cards (a radio group): the group number,
// each of its meetings and the seats left, so the choice is made with the timing in view.
function GroupChoices({ offering, type, value, onChange }) {
  const slots = usableSlots(offering, type);
  const label = `${offering.course.code} ${TYPE_LABELS[type]?.toLowerCase() ?? type} group`;
  const missing = value && !slots.some((slot) => slot._id === value);

  function onKeyDown(event, index) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = slots[(index + step + slots.length) % slots.length];
    onChange(next._id);
    event.currentTarget.parentElement.querySelector(`[data-slot="${next._id}"]`)?.focus();
  }

  return <div className="template-type-row">
    <span className="template-type-label">{TYPE_LABELS[type] ?? capitalize(type)}</span>
    <div className="template-groups" role="radiogroup" aria-label={label} aria-required="true">
      {slots.map((slot, index) => {
        const checked = slot._id === value;
        const tabbable = checked || (!value || missing ? index === 0 : false);
        return <button key={slot._id} type="button" role="radio" aria-checked={checked} data-slot={slot._id}
          tabIndex={tabbable ? 0 : -1} className={`template-group${checked ? ' is-selected' : ''}`}
          onClick={() => onChange(slot._id)} onKeyDown={(event) => onKeyDown(event, index)}>
          <span className="template-group-head">
            <strong>Group {slot.groupNumber}</strong>
            {checked && <Icon name="check" size={16} />}
          </span>
          {slot.sessions.map((session) => <span className="template-group-session" key={`${session.day}-${session.startMinute}`}>
            {capitalize(session.day).slice(0, 3)} {timeLabel(session.startMinute)}–{timeLabel(session.endMinute)} · {session.room}
          </span>)}
          <span className={`template-group-seats${slot.remainingCapacity <= 0 ? ' is-full' : ''}`}>
            {slot.remainingCapacity <= 0 ? 'No seats left' : `${slot.remainingCapacity} seats left`}
          </span>
        </button>;
      })}
    </div>
    {missing && <p className="template-course-note" role="alert">The previously chosen group is no longer available. Choose another.</p>}
  </div>;
}

// #28/#29 course list: tick a course to include it, then pick one group per required session type.
// Searching only hides rows: a course that is already selected keeps its groups while hidden.
export function TemplateCoursePicker({ offerings, entries, onToggle, onSlotChange, disabled }) {
  const { query, setQuery, results } = useInstantSearch(offerings, offeringFields);
  return <>
    {offerings.length > 6 && <label className="filter-bar-search template-course-search">
      <Icon name="search" size={18} />
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search courses"
        placeholder="Search courses by code or title" autoComplete="off" />
    </label>}
    {results.length === 0 && <p className="template-muted">No course matches “{query.trim()}”.</p>}
    <ul className="template-course-list">
      {results.map((offering) => {
        const entry = entries.find((item) => item.offering === offering._id);
        const usable = isUsable(offering);
        const chosen = entry ? offering.requiredSlotTypes.filter((type) => usableSlots(offering, type)
          .some((slot) => slot._id === entry[`${type}Slot`])).length : 0;
        const needed = offering.requiredSlotTypes.length;
        const staleTypes = entry && Object.keys(entry).some((key) => key.endsWith('Slot') && !offering.requiredSlotTypes.includes(key.slice(0, -4)));
        return <li className={`template-course${entry ? ' is-selected' : ''}${!usable ? ' is-unusable' : ''}`} key={offering._id}>
          <label className="template-course-head">
            <input type="checkbox" checked={Boolean(entry)} disabled={disabled || (!usable && !entry)} onChange={() => onToggle(offering._id)} />
            <span className="template-course-title">
              <strong>{offering.course.code}</strong>
              <span>{offering.course.name}</span>
            </span>
            {entry && usable && <span className={`badge ${chosen === needed ? 'badge-mint' : 'badge-butter'}`}>
              {chosen === needed ? 'Groups chosen' : `${chosen} of ${needed} groups`}
            </span>}
            <span className="template-course-hours">{offering.course.creditHours} cr</span>
          </label>
          {!usable && <p className="template-course-note">{offering.isAvailable === false
            ? 'No longer offered for this group. Remove it and choose a published eligible course.'
            : 'Required groups are missing. Ask an Administrator to complete this offering.'}</p>}
          {staleTypes && <p className="template-course-note">The required session types have changed. Remove and reselect this course to choose its current groups.</p>}
          {entry && usable && <div className="template-course-body">
            {offering.requiredSlotTypes.map((type) => <GroupChoices key={type} offering={offering} type={type}
              value={entry[`${type}Slot`] ?? ''} onChange={(slotId) => onSlotChange(offering._id, type, slotId)} />)}
          </div>}
        </li>;
      })}
    </ul>
  </>;
}
