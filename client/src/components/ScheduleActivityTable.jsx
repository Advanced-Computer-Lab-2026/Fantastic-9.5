import { useEffect, useState } from 'react';
import { useScheduleActivity } from '../hooks/useScheduleActivity.js';
import { exportScheduleActivityApi } from '../api/scheduleActivityApi.js';
import { EmptyState } from './EmptyState.jsx';
import { FilterChips } from './FilterChips.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import { LoadingState } from './LoadingState.jsx';
import './ScheduleActivityFilters.css';

const ACTION_LABELS = { processed: 'Processed', reopened: 'Reopened' };
const ROLE_LABELS = { admin: 'Administrator', coordinator: 'Coordinator', advisor: 'Advisor' };

const formatDateTime = (value) => new Date(value).toLocaleString();

// #123: the recorded processing/reopening history. With `studentId` it shows one student's entries
// (the student column is then redundant and hidden); without it, every advising student's.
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
      link.href = url; link.download = 'schedule-activity.csv'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportFailure) {
      setExportError(exportFailure.message);
    } finally { setExporting(false); }
  };
  return (
    <>
      <ActivityFilters filters={filters} onApply={setFilters} studentId={studentId} total={data?.total} loading={loading} />
      {/* Table actions sit above the table, on the right. */}
      {data?.items?.length > 0 && <div className="activity-table-toolbar">
        <button type="button" className="btn-primary btn-sm" onClick={exportRows} disabled={exporting}>
          {exporting ? 'Exporting…' : 'Export displayed history'}
        </button>
      </div>}
      {exportError && <p className="alert-error" role="alert">{exportError}</p>}
      <ActivityResults {...{ studentId, data, error, loading, page, setPage, reload }} filtered={Object.values(filters).some(Boolean)} />
    </>
  );
}

const EMPTY_FILTERS = { action: '', from: '', to: '', search: '' };
const SEARCH_DELAY_MS = 300;
const formatDay = (value) => new Date(`${value}T00:00:00`).toLocaleDateString();

// #124 action type and date range; #125 search by student ID or email, or staff name / GUC email. Selects and dates
// apply at once; typing waits briefly so the history is not reloaded on every letter.
function ActivityFilters({ filters, onApply, studentId, total, loading }) {
  const [search, setSearch] = useState(filters.search);

  useEffect(() => {
    const timer = setTimeout(() => {
      onApply((current) => (current.search === search.trim() ? current : { ...current, search: search.trim() }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, onApply]);

  const setFilter = (name, value) => onApply({ ...filters, [name]: value });
  const clear = () => { setSearch(''); onApply(EMPTY_FILTERS); };
  const chips = [];
  if (filters.search) chips.push({ key: 'search', label: `Search: ${filters.search}`, onRemove: () => { setSearch(''); setFilter('search', ''); } });
  if (filters.action) chips.push({ key: 'action', label: `Action: ${ACTION_LABELS[filters.action]}`, onRemove: () => setFilter('action', '') });
  if (filters.from) chips.push({ key: 'from', label: `From: ${formatDay(filters.from)}`, onRemove: () => setFilter('from', '') });
  if (filters.to) chips.push({ key: 'to', label: `To: ${formatDay(filters.to)}`, onRemove: () => setFilter('to', '') });

  const noun = total === 1 ? 'entry matches' : 'entries match';
  const summary = loading || total == null ? 'Searching…' : `${total} ${noun}`;

  return (
    <section className="activity-filters" aria-label="Search and filter schedule history">
      <div className="activity-filter-bar">
        <InstantSearch className="activity-filter-search" label="Search history"
          placeholder={studentId ? 'Staff name or GUC email' : 'Student ID or email, staff name or email'}
          value={search} onChange={setSearch} />
        <label className="form-group">
          <span className="form-label">Action</span>
          <select className="form-input" value={filters.action} onChange={(event) => setFilter('action', event.target.value)}>
            <option value="">All actions</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="form-group">
          <span className="form-label">From</span>
          <input className="form-input" type="date" value={filters.from} max={filters.to || undefined}
            onChange={(event) => setFilter('from', event.target.value)} />
        </label>
        <label className="form-group">
          <span className="form-label">To</span>
          <input className="form-input" type="date" value={filters.to} min={filters.from || undefined}
            onChange={(event) => setFilter('to', event.target.value)} />
        </label>
      </div>
      <FilterChips chips={chips} summary={summary} onClear={clear} />
    </section>
  );
}

function ActivityResults({ studentId, data, error, loading, page, setPage, reload, filtered }) {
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
      <EmptyState title={filtered ? 'No matching schedule activity' : 'No schedule activity yet'}>
        {filtered ? 'No entries match the current search and filters. Try widening them or clear them.' : studentId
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
              {!studentId && <th scope="col">Student ID</th>}
              <th scope="col">Action</th>
              <th scope="col">Schedule version</th>
              <th scope="col">Staff member</th>
              <th scope="col">Role</th>
              <th scope="col">Date and time</th>
              <th scope="col">Reopening reason</th>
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
