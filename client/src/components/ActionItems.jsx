import { useAuth } from '../hooks/useAuth.js';
import { useActionItems } from '../hooks/useActionItems.js';
import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';
import './ActionItems.css';

// Staff home page content: one row per thing waiting on the signed-in Administrator, Coordinator or Advisor.
export function ActionItems() {
  const { user } = useAuth();
  const { items, loading, failed, reload } = useActionItems(user);

  if (loading) return <LoadingState label="Loading your action items…" rows={4} />;
  return (
    <>
      {failed && <div className="alert-error" role="alert">
        Some action items could not be loaded.{' '}
        <button type="button" className="btn-ghost btn-sm" onClick={reload}>Try again</button>
      </div>}
      {items.length === 0 && !failed
        ? <EmptyState title="Nothing needs your action">New requests and updates will appear here.</EmptyState>
        : <ul className="action-items">
          {items.map((entry) => (
            <li key={entry.key}>
              <a className="card action-item" href={`#${entry.page}`}>
                <span className="action-item-count">{entry.count}</span>
                <span className="action-item-text">
                  <span className="action-item-label">{entry.label}</span>
                  <span className="action-item-hint">{entry.hint}</span>
                </span>
                <svg className="action-item-chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6" /></svg>
              </a>
            </li>
          ))}
        </ul>}
    </>
  );
}
