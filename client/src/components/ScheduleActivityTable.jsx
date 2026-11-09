import { useScheduleActivity } from '../hooks/useScheduleActivity.js';
import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';

const ACTION_LABELS = { processed: 'Processed', reopened: 'Reopened' };
const ROLE_LABELS = { admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor' };

const formatDateTime = (value) => new Date(value).toLocaleString();

// #123: the recorded processing/reopening history. With `studentId` it shows one student's entries
// (the student column is then redundant and hidden); without it, every advising student's.
export function ScheduleActivityTable({ studentId = '' }) {
  const { data, error, loading, page, setPage, reload } = useScheduleActivity(studentId);

  if (loading) return <LoadingState label="Loading schedule history…" />;
  if (error) {
    return (
      <div className="card student-detail-state">
        <p className="alert-error" role="alert">{error}</p>
        <button type="button" className="btn-primary" onClick={reload}>Try again</button>
      </div>
    );
  }
  if (data.items.length === 0) {
    return (
      <EmptyState title="No schedule activity yet">
        {studentId
          ? 'This student’s schedule has not been processed or reopened. Entries appear here automatically when it is.'
          : 'No advising schedule has been processed or reopened yet. Entries appear here automatically when one is.'}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {!studentId && <th>Student ID</th>}
              <th>Action</th>
              <th>Schedule version</th>
              <th>Staff member</th>
              <th>Role</th>
              <th>Date and time</th>
              <th>Reopening reason</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((entry) => (
              <tr key={entry.id}>
                {!studentId && <td data-label="Student ID"><strong>{entry.studentId ?? '—'}</strong><br /><span className="text-muted">{entry.studentName}</span></td>}
                <td data-label="Action">
                  <span className={`badge ${entry.action === 'processed' ? 'badge-mint' : 'badge-butter'}`}>{ACTION_LABELS[entry.action]}</span>
                </td>
                <td data-label="Schedule version">v{entry.scheduleVersion}</td>
                <td data-label="Staff member">{entry.staff.fullName}<br /><span className="text-muted">{entry.staff.email}</span></td>
                <td data-label="Role">{ROLE_LABELS[entry.staff.role] ?? entry.staff.role}</td>
                <td data-label="Date and time">{formatDateTime(entry.performedAt)}</td>
                <td data-label="Reopening reason">{entry.reopenReason ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.pages > 1 && (
        <nav className="activity-pager" aria-label="Schedule history pages">
          <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-muted">Page {data.page} of {data.pages} · {data.total} entries</span>
          <button type="button" className="btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </>
  );
}
