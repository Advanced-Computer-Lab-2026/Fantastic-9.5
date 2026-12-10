// Shown when Copilot found no valid schedule: the exact reasons and the next step for each.
export function CopilotNoOptions({ reasons, onOpenExtraHours }) {
  const mentionsHours = reasons.some((reason) => /credit hours/.test(reason));
  return <div className="copilot-no-options" role="status">
    <h5>No valid schedule found</h5>
    <ul>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    <p className="student-muted">Nothing in the draft changed. Fix the cause above, then generate again.</p>
    {mentionsHours && onOpenExtraHours && <button type="button" className="btn-ghost btn-sm" onClick={onOpenExtraHours}>Open extra hours</button>}
  </div>;
}
