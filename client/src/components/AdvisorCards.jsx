import './AdvisorCards.css';

const NEXT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const initials = (name) => name.split(/\s+/).filter((part) => !/^dr\.?$/i.test(part)).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

// The advisors a student can book (#98), one card each: name, next free slot and how many are free.
// Soonest first, as the API sends them. Clicking a card chooses that advisor.
export function AdvisorCards({ advisors, value, onSelect }) {
  return (
    <div className="advisor-cards" role="radiogroup" aria-label="Advisor">
      {advisors.map((advisor) => {
        const chosen = advisor.userId === value;
        return (
          <button key={advisor.userId} type="button" role="radio" aria-checked={chosen}
            className={`advisor-card${chosen ? ' is-chosen' : ''}`} onClick={() => onSelect(advisor.userId)}>
            <span className="advisor-card-avatar" aria-hidden="true">{initials(advisor.fullName)}</span>
            <span className="advisor-card-text">
              <strong>{advisor.fullName}</strong>
              <span>Next: {NEXT.format(new Date(advisor.nextAt))}</span>
              <span className="advisor-card-free">{advisor.freeSlots} free slot{advisor.freeSlots === 1 ? '' : 's'}
                {' · '}{advisor.days.length} day{advisor.days.length === 1 ? '' : 's'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
