import { termLabel } from '../utils/graduationPlanFormat.js';

// Live per-term totals while building, so credit-hour limits are visible before saving.
export function GraduationPlanSummary({ totals, unassignedCount, electivesPlanned, electivesNeeded }) {
  return <section className="card plan-section" aria-labelledby="plan-summary-heading">
    <h2 id="plan-summary-heading">Plan summary</h2>
    <ul className="plan-checklist">
      <li className={unassignedCount ? 'plan-pending' : 'plan-ok'}>
        {unassignedCount ? `${unassignedCount} required ${unassignedCount === 1 ? 'course is' : 'courses are'} not assigned yet` : 'Every required course is assigned'}
      </li>
      <li className={electivesPlanned === electivesNeeded ? 'plan-ok' : 'plan-pending'}>
        Electives: {electivesPlanned} of {electivesNeeded} planned
      </li>
    </ul>
    {totals.length ? <div className="plan-terms">{totals.map((term) => {
      const over = term.hours > term.creditLimit;
      return <div key={term.key} className={`plan-term ${over ? 'plan-term-over' : ''}`}>
        <strong>{termLabel(term)}</strong>
        <span>{term.courseCount} {term.courseCount === 1 ? 'course' : 'courses'}</span>
        <span className="plan-number">{term.hours} / {term.creditLimit} credit hours{term.approvedLimit ? ' (approved limit)' : ''}</span>
        {over && <span className="plan-warning" role="status">Over the limit by {term.hours - term.creditLimit}</span>}
      </div>;
    })}</div> : <p className="plan-muted">Choose a term for each course to see the totals per term.</p>}
  </section>;
}
