import { LoadingState } from './LoadingState.jsx';
// Shared loading/error/empty states and keyboard-accessible selection for resource lists.
export function SelectableList({ items, loading, error, emptyMessage, onRetry, onSelect, renderItem }) {
  if (loading) return <LoadingState label="Loading results…" />;
  if (error) return <div className="alert-error" role="alert">{error}{' '}
    <button type="button" className="btn-quick" onClick={onRetry}>Retry</button>
  </div>;
  if (!items.length) return <p className="template-empty">{emptyMessage}</p>;
  return <ul className="selectable-list">{items.map((item) => <li key={item._id}>
    <button className="selectable-list-row" type="button" onClick={() => onSelect(item._id)}>{renderItem(item)}</button>
  </li>)}</ul>;
}
