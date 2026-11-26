import { SUMMARY_ALL, SUMMARY_PENDING } from '../utils/pendingWork.js';

// Both controls filter the same roster. The counts stay visible while the table reloads.
export function PendingWorkFilters({ totals, summary, onSummary, options, status, onStatus }) {
  const summaries = [
    { value: SUMMARY_ALL, label: 'Active students', count: totals.students },
    { value: SUMMARY_PENDING, label: 'With pending requests', count: totals.withPendingRequests },
  ];
  const all = summary === SUMMARY_ALL ? totals.students : totals.withPendingRequests;

  return (
    <>
      <div className="pending-summary" role="group" aria-label="Students shown">
        {summaries.map(({ value, label, count }) => (
          <button key={value} type="button" className={`journey-pill journey-pill-outline pending-summary-option${value === SUMMARY_PENDING && count > 0 ? ' pending-summary-attention' : ''}`}
            aria-pressed={summary === value} onClick={() => onSummary(value)}>
            {label}
            <span className="pending-summary-count">{count}</span>
          </button>
        ))}
      </div>
      <label className="pending-field">
        <span className="form-label">Workflow status</span>
        <select className="form-input" value={status} onChange={(event) => onStatus(event.target.value)}>
          <option value="">All statuses ({all})</option>
          {options.map((option) => <option key={option.status} value={option.status}>{option.status} ({option.count})</option>)}
        </select>
      </label>
    </>
  );
}
