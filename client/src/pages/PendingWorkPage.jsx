import { useMemo, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { FilterBar } from '../components/FilterBar.jsx';
import { PendingWorkQueue } from '../components/PendingWorkQueue.jsx';
import { usePendingWork } from '../hooks/usePendingWork.js';
import { filterGroups, matchesFilters, plural, statusOptions, SUMMARY_ALL, SUMMARY_PENDING, termLabel, uniqueStudents } from '../utils/pendingWork.js';
import './PendingWorkPage.css';
import { Select } from '../components/Select.jsx';

const GROUPINGS = [
  { value: 'studentType', label: 'Student type' },
  { value: 'requestType', label: 'Request type' },
  { value: 'advisor', label: 'Advisor' },
];

// #122: which term, how many students have requests awaiting action, and what blocks each student.
// The summary card and workflow status are client-side filters over the fetched grouping, so they
// survive a change of grouping. Statuses are derived on the server; the queue is read-only.
export function PendingWorkPage({ onBack }) {
  const [groupBy, setGroupBy] = useState('studentType');
  const [summary, setSummary] = useState(SUMMARY_ALL);
  const [status, setStatus] = useState('');
  const { data, shown, error, loading, reload } = usePendingWork(groupBy);

  // Totals and statuses do not depend on the grouping, so the filters stay in place while a new grouping loads.
  const students = useMemo(() => (shown ? uniqueStudents(shown.groups) : []), [shown]);
  const options = useMemo(() => statusOptions(students, summary), [students, summary]);
  const groups = useMemo(() => (data ? filterGroups(data.groups, { summary, status }) : []), [data, summary, status]);
  const matching = students.filter((student) => matchesFilters(student, { summary, status })).length;
  const hasRoster = Boolean(shown?.term) && shown.totals.students > 0;
  const clearFilters = () => { setSummary(SUMMARY_ALL); setStatus(''); };

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <div className="journey-head">
          <BackLink variant="icon" onClick={onBack} />
          <PageHeader title="Pending work"
            subtitle={shown?.term ? termLabel(shown.term) : undefined} />
        </div>

        {error && (
          <section className="journey-panel journey-state">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </section>
        )}
        {!error && !shown && <section className="journey-panel"><LoadingState label="Loading pending work…" rows={5} /></section>}
        {!error && shown && !shown.term && (
          <section className="journey-panel">
            <EmptyState title="No current term">
              Pending work is shown for the current academic term, and none is running today. An Administrator sets the term dates.
            </EmptyState>
          </section>
        )}
        {!error && shown?.term && !hasRoster && (
          <section className="journey-panel">
            <EmptyState title="No active students">
              No active students are enrolled in {termLabel(shown.term)}, so there is no work to review yet.
            </EmptyState>
          </section>
        )}

        {!error && hasRoster && <>
          {/* The site's shared list toolbar. Both filters are client-side and keep their counts; grouping
              is a view setting, so it sits with the page's own controls and never shows as active. */}
          <FilterBar label="Filter the student queue" onClearAll={clearFilters}
            summary={loading ? 'Loading students…' : plural(matching, 'student')}
            filters={[
              { key: 'students', label: 'Students', allLabel: `All active (${shown.totals.students})`,
                value: summary === SUMMARY_PENDING ? SUMMARY_PENDING : '',
                onChange: (value) => setSummary(value || SUMMARY_ALL),
                options: [{ value: SUMMARY_PENDING, label: `With pending requests (${shown.totals.withPendingRequests})` }] },
              { key: 'status', label: 'Workflow status', value: status, onChange: setStatus,
                allLabel: `All statuses (${summary === SUMMARY_ALL ? shown.totals.students : shown.totals.withPendingRequests})`,
                options: options.map((option) => ({ value: option.status, label: `${option.status} (${option.count})` })) },
            ]}
            actions={<Select pillLabel="Group by" className="pending-group-by" value={groupBy} onChange={setGroupBy}
              options={GROUPINGS} menuWidth={220} />} />
          <h2 className="pending-queue-heading">Student queue</h2>
          {loading && <section className="journey-panel"><LoadingState label="Loading pending work…" rows={5} /></section>}
          {!loading && groups.length === 0 && (
            <section className="journey-panel">
              <EmptyState title="No students match these filters">
                Choose another workflow status or clear the filters to see all active students.
              </EmptyState>
            </section>
          )}
          {!loading && <PendingWorkQueue groups={groups} />}
        </>}
      </main>
    </div>
  );
}
