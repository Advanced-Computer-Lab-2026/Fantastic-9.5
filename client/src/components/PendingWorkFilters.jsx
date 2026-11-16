import { SUMMARY_ALL, SUMMARY_PENDING } from '../utils/pendingWork.js';

// More statuses than this would wrap past three rows of tiles, so they become a select at every width.
const MAX_TILE_OPTIONS = 12;

// Summary cards (which students) and workflow status tiles (#122). Both are filters, not steps:
// independent buttons with aria-pressed, no arrows or progress. A native select replaces the tiles
// on narrow screens.
export function PendingWorkFilters({ totals, summary, onSummary, options, status, onStatus }) {
  const cards = [
    { value: SUMMARY_ALL, label: 'Active students', count: totals.students },
    { value: SUMMARY_PENDING, label: 'Students with pending requests', count: totals.withPendingRequests },
  ];
  const all = summary === SUMMARY_ALL ? totals.students : totals.withPendingRequests;
  const selectOnly = options.length + 1 > MAX_TILE_OPTIONS;

  return <div className="pending-overview">
    <div className="pending-block">
      <div className="pending-summary" role="group" aria-labelledby="pending-summary-caption">
        {cards.map((card) => (
          <button key={card.value} type="button" className="pending-summary-card" aria-pressed={summary === card.value}
            onClick={() => onSummary(card.value)}>
            <span className="pending-summary-count">{card.count}</span>
            <span className="pending-summary-label">{card.label}</span>
          </button>
        ))}
      </div>
      <p className="pending-block-caption" id="pending-summary-caption">Students shown</p>
    </div>
    <div className={`pending-block${selectOnly ? ' pending-status-select-only' : ''}`}>
      <div className="pending-status-frame">
        <div className="pending-status-strip" role="group" aria-labelledby="pending-status-caption">
          <button type="button" className="pending-status-option" aria-pressed={!status} onClick={() => onStatus('')}>
            <span className="pending-status-count">{all}</span> All statuses
          </button>
          {options.map((option) => (
            <button key={option.status} type="button" className="pending-status-option" aria-pressed={status === option.status}
              onClick={() => onStatus(option.status)}>
              <span className="pending-status-count">{option.count}</span> {option.status}
            </button>
          ))}
        </div>
      </div>
      <label className="pending-status-select">
        <span className="visually-hidden">Workflow status</span>
        <select className="form-input" value={status} onChange={(event) => onStatus(event.target.value)}>
          <option value="">All statuses ({all})</option>
          {options.map((option) => <option key={option.status} value={option.status}>{option.status} ({option.count})</option>)}
        </select>
      </label>
      <p className="pending-block-caption" id="pending-status-caption">Workflow status</p>
    </div>
  </div>;
}
