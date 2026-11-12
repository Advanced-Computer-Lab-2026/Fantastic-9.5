import './StateMessages.css';

// Loading placeholder: skeleton rows with a polite live-region label, so layout does not jump.
export function LoadingState({ label = 'Loading…', rows = 3 }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => <span key={index} className="skeleton-row" aria-hidden="true" />)}
    </div>
  );
}
