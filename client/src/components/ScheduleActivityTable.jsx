import { useEffect, useState } from 'react';
import { useScheduleActivity } from '../hooks/useScheduleActivity.js';
import { exportScheduleActivityApi } from '../api/scheduleActivityApi.js';
import { EmptyState } from './EmptyState.jsx';
import { FilterBar } from './FilterBar.jsx';
import { LoadingState } from './LoadingState.jsx';

const ACTION_LABELS = { processed: 'Processed', reopened: 'Reopened' };
const ROLE_LABELS = { admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor' };

const formatDateTime = (value) => new Date(value).toLocaleString();

// Scope the processing audit log to one student when opened from their details.
export function ScheduleActivityTable({ studentId = '' }) {
  const { data, error, loading, page, setPage, reload, filters, setFilters } = useScheduleActivity(studentId);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const exportRows = async () => {
    setExporting(true); setExportError('');
    try {
      // Export exactly the page currently shown in the table, with the same filters.
      const blob = await exportScheduleActivityApi({ studentId, page, filters });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'schedule-processing-history.csv'; link.click();
      URL.revokeObjectURL(url);
    } catch (exportFailure) {
      setExportError(exportFailure.message);
    } finally { setExporting(false); }
  };
  return (
    <>
      {/* Export sits on the filter row, on the right, like the other list pages. */}
      <ActivityFilters filters={filters} onApply={setFilters} studentId={studentId} total={data?.total} loading={loading}
        actions={data?.items?.length > 0 && (
          <button type="button" className="btn-primary" onClick={exportRows} disabled={exporting}>
            {exporting ? 'Exporting…' : 'Export displayed history'}
          </button>
        )} />
      {exportError && <p className="alert-error" role="alert">{exportError}</p>}
      <ActivityResults {...{ studentId, data, error, loading, page, setPage, reload }} filtered={Object.values(filters).some(Boolean)} />
    </>
  );
}

const EMPTY_FILTERS = { action: '', from: '', to: '', search: '' };
const SEARCH_DELAY_MS = 300;

// #124 action type and date range; #125 search by student ID or email, or staff name / GUC email. Selects and dates
// apply at once; typing waits briefly so the history is not reloaded on every letter.
function ActivityFilters({ filters, onApply, studentId, total, loading, actions }) {
  const [search, setSearch] = useState(filters.search);

  useEffect(() => {
    const timer = setTimeout(() => {
      onApply((current) => (current.search === search.trim() ? current : { ...current, search: search.trim() }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, onApply]);

  const setFilter = (name) => (value) => onApply({ ...filters, [name]: value });
  const clear = () => { setSearch(''); onApply(EMPTY_FILTERS); };

  const noun = total === 1 ? 'entry matches' : 'entries match';
  const summary = loading || total == null ? 'Searching…' : `${total} ${noun}`;

  return (
    <FilterBar label="Search and filter schedule processing history" summary={summary} onClearAll={clear} actions={actions}
      search={{ value: search, onChange: setSearch, label: 'Search processing history',
        placeholder: studentId ? 'Staff name or GUC email' : 'Student ID or email, staff name or email' }}
      filters={[
        { key: 'action', label: 'Action', allLabel: 'All actions', value: filters.action, onChange: setFilter('action'),
          options: Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })) },
        { key: 'date', label: 'Date', type: 'dateRange', from: filters.from, to: filters.to,
          onChange: ({ from, to }) => onApply({ ...filters, from, to }) },
      ]} />
  );
}

function ActivityResults({ studentId, data, error, loading, page, setPage, reload, filtered }) {
  if (loading) return <LoadingState label="Loading schedule processing history…" />;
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
      <EmptyState title={filtered ? 'No matching processing records' : 'No processing history yet'}>
        {filtered ? 'Clear or adjust the search, action, or date filters to see more records.' : studentId
          ? 'Processing and reopening actions for this student will appear here automatically.'
          : 'Records appear here when staff process or reopen an advising schedule.'}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Student ID</th>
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
                <td data-label="Student ID">
                  <strong>{entry.studentId ?? '—'}</strong>
                  {!studentId && <><br /><span className="text-muted">{entry.studentName}</span></>}
                </td>
                <td data-label="Action">
                  <span className={`badge ${entry.action === 'processed' ? 'badge-mint' : 'badge-butter'}`}>{ACTION_LABELS[entry.action]}</span>
                </td>
                <td data-label="Schedule version">v{entry.scheduleVersion}</td>
                <td data-label="Staff member">{entry.staff.fullName}<br /><span className="text-muted">{entry.staff.email}</span></td>
                <td data-label="Role">{ROLE_LABELS[entry.staff.role] ?? entry.staff.role}</td>
                <td data-label="Date and time"><time dateTime={entry.performedAt}>{formatDateTime(entry.performedAt)}</time></td>
                <td data-label="Reopening reason">{entry.reopenReason ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.pages > 1 && (
        <nav className="activity-pager" aria-label="Schedule processing history pages">
          <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-muted">Page {data.page} of {data.pages} · {data.total} entries</span>
          <button type="button" className="btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </>
  );
}
