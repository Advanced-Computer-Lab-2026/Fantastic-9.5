import './AdvisorList.css';

const NEXT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const initials = (name) => name.split(/\s+/).filter((part) => !/^dr\.?$/i.test(part)).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

// The advisors a student can book (#98) as a compact list, soonest free slot first: one row each with the
// name, the next free slot and the number of free slots. The list scrolls when there are many advisors.
export function AdvisorList({ advisors, value, onSelect }) {
  return (
    <div className="advisor-list" role="radiogroup" aria-label="Advisors with free slots">
      {advisors.map((advisor) => {
        const chosen = advisor.userId === value;
        return (
          <button key={advisor.userId} type="button" role="radio" aria-checked={chosen}
            className={`advisor-row${chosen ? ' is-chosen' : ''}`} onClick={() => onSelect(advisor.userId)}>
            <span className="advisor-row-avatar" aria-hidden="true">{initials(advisor.fullName)}</span>
            <span className="advisor-row-text">
              <strong>{advisor.fullName}</strong>
              <span>Next {NEXT.format(new Date(advisor.nextAt))}</span>
            </span>
            <span className="advisor-row-count" title={`${advisor.freeSlots} free slots over ${advisor.days.length} day${advisor.days.length === 1 ? '' : 's'}`}>
              {advisor.freeSlots}<span className="visually-hidden"> free slots</span></span>
          </button>
        );
      })}
    </div>
  );
}
