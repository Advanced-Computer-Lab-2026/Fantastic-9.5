import { constraintSourceLabel, describeConstraint } from '../utils/copilotFormat.js';

// The constraints Copilot ranks options by: the student's ranked preferences and any read from their note.
// Each can be switched off for this run. `readOnly` lists them without checkboxes (Copilot activity).
export function CopilotConstraintList({ constraints, onToggle, disabled = false, readOnly = false }) {
  if (!constraints.length) {
    return <p className="student-muted">No preferences. Options are ranked by credit hours and a compact week.</p>;
  }
  return <ul className="copilot-constraints">
    {constraints.map((constraint) => {
      const text = describeConstraint(constraint);
      const chip = <span className={`journey-chip ${constraint.source === 'note' ? 'journey-chip-accent' : 'journey-chip-neutral'}`}>
        {constraintSourceLabel(constraint)}
      </span>;
      return <li key={constraint.key} className={constraint.enabled ? '' : 'is-off'}>
        {readOnly ? <div className="copilot-constraint-row">
          <span>{text}{!constraint.enabled && <span className="student-muted"> (switched off)</span>}</span>{chip}
        </div> : <label className="copilot-constraint-row">
          <input type="checkbox" checked={constraint.enabled} disabled={disabled} onChange={() => onToggle(constraint.key)} />
          <span>{text}</span>{chip}
        </label>}
        {constraint.quote && <p className="copilot-quote">From the note: “{constraint.quote}”</p>}
      </li>;
    })}
  </ul>;
}
