import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';
import { REMOVAL_STATUS_BADGES, REMOVAL_STATUS_LABELS, formatRemovalTimestamp, removalBasis } from '../utils/removalRequestFormat.js';

export function MandatoryRemovalRequestTable({ data, loading, error, filtered, page, onPage, onSelect, onRetry, onClear }) {
  if (loading) return <LoadingState label="Loading removal requests…" rows={5} />;
  if (error) {
    return <EmptyState title="Couldn't load the removal requests"
      action={<button type="button" className="btn-primary" onClick={onRetry}>Try again</button>}>
      {error}
    </EmptyState>;
  }
  if (!data.items.length) {
    return filtered
      ? <EmptyState title="No matching requests"
        action={<button type="button" className="btn-ghost" onClick={onClear}>Clear all filters</button>}>
        Try a different search or widen the filters.
      </EmptyState>
      : <EmptyState title="No removal requests yet">
        Requests appear here when an Advisor asks to remove a mandatory course from an advising student&apos;s list.
      </EmptyState>;
  }
  return <>
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr><th>Student</th><th>Course</th><th>Advisor</th><th>Reason</th><th>Submitted (Cairo)</th><th>Status</th></tr>
        </thead>
        <tbody>
          {data.items.map((request) => <tr key={request.id} className="clickable-row" onClick={() => onSelect(request.id)}>
            <td data-label="Student">
              <span><button type="button" className="link-button" aria-label={`Open request: ${request.student.fullName}, ${request.course.code}`}
                onClick={(event) => { event.stopPropagation(); onSelect(request.id); }}>{request.student.fullName}</button>
                <br /><small className="text-muted">{request.student.studentId}</small></span>
            </td>
            <td data-label="Course"><strong>{request.course.code}</strong></td>
            <td data-label="Advisor">
              {request.advisor ? request.advisor.fullName : 'Unknown advisor'}
            </td>
            <td data-label="Reason">{removalBasis(request)}</td>
            <td data-label="Submitted (Cairo)">{formatRemovalTimestamp(request.submittedAt)}</td>
            <td data-label="Status"><span className={`badge ${REMOVAL_STATUS_BADGES[request.status]}`}>{REMOVAL_STATUS_LABELS[request.status]}</span></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {data.pages > 1 && <nav className="pagination" aria-label="Removal request pages">
      <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {data.page} of {data.pages}</span>
      <button type="button" className="btn-ghost" disabled={page >= data.pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>}
  </>;
}
