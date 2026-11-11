import './FilterChips.css';

// Active filters as removable chips with a result count and "Clear all".
// `chips` is [{ key, label, onRemove }].
export function FilterChips({ chips, summary, onClear }) {
  return (
    <div className="filter-summary">
      <p className="instant-search-summary" role="status" aria-live="polite">{summary}</p>
      {chips.length > 0 && (
        <ul className="filter-chips" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button type="button" className="filter-chip" onClick={chip.onRemove} aria-label={`Remove filter ${chip.label}`}>
                {chip.label} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
          <li><button type="button" className="link-button filter-clear" onClick={onClear}>Clear all</button></li>
        </ul>
      )}
    </div>
  );
}
