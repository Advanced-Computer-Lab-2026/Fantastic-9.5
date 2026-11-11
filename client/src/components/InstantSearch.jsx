import './InstantSearch.css';

// Search box for lists that react to every typed letter. It is controlled: the page keeps the
// query (client-side filtering with useInstantSearch, or sent to the server for paged lists).
// `summary` is an optional live-region line such as "3 of 12 students"; Escape clears the box.
export function InstantSearch({ value, onChange, label, placeholder, summary, className = '' }) {
  return (
    <div className={`instant-search ${className}`.trim()}>
      <label className="instant-search-field">
        <span className="form-label">{label}</span>
        <input
          className="form-input"
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape' && value) onChange(''); }}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck="false"
        />
      </label>
      {summary != null && <p className="instant-search-summary" role="status" aria-live="polite">{summary}</p>}
    </div>
  );
}
