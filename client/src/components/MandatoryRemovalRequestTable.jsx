import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';
import { capitalize } from '../utils/scheduleFormat.js';

const REMOVAL_STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const STATUS_BADGES = { pending: 'badge-butter', approved: 'badge-mint', rejected: 'badge-cloud' };
const REASON_LABELS = { makeup1: 'First makeup', makeup2: 'Second makeup', completedHours: 'Completed-hours deferral', restrictedPair: 'Restricted-pair deferral' };

// #65 one page of removal requests, newest first. Read-only: decisions stay on the student's Planning tab.
export function MandatoryRemovalRequestTable({ data, loading, error, searched, page, onPage, onRetry, onClearSearch }) {
  if (loading) return <LoadingState label="Loading removal requests…" rows={5} />;
  if (error) {
    return <EmptyState title="Couldn't load the removal requests"
      action={<button type="button" className="btn-primary" onClick={onRetry}>Try again</button>}>
      {error}
    </EmptyState>;
  }
  if (!data.items.length) {
    return searched
      ? <EmptyState title="No matching requests"
        action={<button type="button" className="btn-ghost" onClick={onClearSearch}>Clear search</button>}>
        No removal request matches that student ID, course code or Advisor. Check the spelling or clear the search.
      </EmptyState>
      : <EmptyState title="No removal requests yet">
        Requests appear here when an Advisor asks to remove a mandatory course from an advising student&apos;s list.
      </EmptyState>;
  }
  return <>
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr><th>Student</th><th>Course</th><th>Advisor</th><th>Reason</th><th>Submitted</th><th>Status</th></tr>
        </thead>
        <tbody>
          {data.items.map((request) => <tr key={request.id}>
            <td data-label="Student" className="cell-nowrap">
              <strong>{request.student.fullName}</strong><br /><small className="text-muted">{request.student.studentId}</small>
            </td>
            <td data-label="Course">
              <strong>{request.course.code}</strong><br /><small className="text-muted">{request.course.name}</small>
              {request.term && <><br /><small className="text-muted">{capitalize(request.term.season)} {request.term.academicYear}</small></>}
            </td>
            <td data-label="Advisor">
              {request.advisor ? <>{request.advisor.fullName}<br /><small className="text-muted cell-ref">{request.advisor.email}</small></> : 'Unknown advisor'}
            </td>
            <td data-label="Reason">{REASON_LABELS[request.reasonType] ?? 'Not specified'}</td>
            <td data-label="Submitted" className="cell-nowrap">{new Date(request.submittedAt).toLocaleString()}</td>
            <td data-label="Status"><span className={`badge ${STATUS_BADGES[request.status]}`}>{REMOVAL_STATUS_LABELS[request.status]}</span></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {data.pages > 1 && <div className="pagination">
      <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {data.page} of {data.pages}</span>
      <button type="button" className="btn-ghost" disabled={page >= data.pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>}
  </>;
}
