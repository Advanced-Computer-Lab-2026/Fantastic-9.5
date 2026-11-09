import { termLabel } from '../utils/graduationPlanFormat.js';

// One-line progress and save controls shown on every tab while a plan is being built or edited,
// so the Advisor never has to scroll back to save or to see what is missing.
export function GraduationPlanStatusBar({ unassignedCount, electivesPlanned, electivesNeeded, overLimitTerms,
  editing, saving, hasAssignments, onCancel }) {
  return <div className="plan-status-bar" role="status" aria-live="polite">
    <ul className="plan-status-items">
      <li className={unassignedCount ? 'plan-pending' : 'plan-ok'}>
        {unassignedCount ? `${unassignedCount} ${unassignedCount === 1 ? 'course' : 'courses'} unassigned` : 'All courses assigned'}
      </li>
      <li className={electivesPlanned === electivesNeeded ? 'plan-ok' : 'plan-pending'}>
        Electives {electivesPlanned}/{electivesNeeded}
      </li>
      {overLimitTerms.map((term) => <li key={term.key} className="plan-pending plan-status-warning">
        {termLabel(term)} over limit ({term.hours}/{term.creditLimit})
      </li>)}
    </ul>
    <div className="plan-status-actions">
      <button type="submit" className="btn-primary" disabled={saving || !hasAssignments}>
        {saving ? 'Saving…' : editing ? 'Save changes' : 'Save draft'}</button>
      {editing && <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel editing</button>}
    </div>
  </div>;
}
