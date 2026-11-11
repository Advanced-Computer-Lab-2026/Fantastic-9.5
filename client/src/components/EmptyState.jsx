import './StateMessages.css';

// Useful empty state: what happened, what to do next, and (optionally) the action to do it.
// `action` is a button or link element.
export function EmptyState({ title, children, action }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
