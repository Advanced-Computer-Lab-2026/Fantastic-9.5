import { useMemo, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { PendingWorkFilters } from '../components/PendingWorkFilters.jsx';
import { PendingWorkQueue } from '../components/PendingWorkQueue.jsx';
import { usePendingWork } from '../hooks/usePendingWork.js';
import { filterGroups, matchesFilters, plural, statusOptions, SUMMARY_ALL, termLabel, uniqueStudents } from '../utils/pendingWork.js';
import './PendingWorkPage.css';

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
  const filtered = summary !== SUMMARY_ALL || Boolean(status);
  const hasRoster = Boolean(shown?.term) && shown.totals.students > 0;
  const clearFilters = () => { setSummary(SUMMARY_ALL); setStatus(''); };

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <div className="journey-head">
          <BackLink variant="icon" label="dashboard" onClick={onBack} />
          <PageHeader title={<>Pending work</>}
            subtitle={shown?.term ? termLabel(shown.term) : 'Workflow status, blocking step and requests awaiting action.'} />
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
          <section className="journey-panel" aria-labelledby="pending-overview-title">
            <div className="journey-panel-head">
              <h2 id="pending-overview-title">Workflow overview</h2>
              {filtered && <button type="button" className="journey-pill journey-pill-outline" onClick={clearFilters}>Clear filters</button>}
            </div>
            <PendingWorkFilters totals={shown.totals} summary={summary} onSummary={setSummary}
              options={options} status={status} onStatus={setStatus} />
          </section>
          <div className="pending-toolbar">
            <div className="pending-group-by" role="group" aria-labelledby="pending-group-by-label">
              <span className="form-label" id="pending-group-by-label">Group by</span>
              {GROUPINGS.map((option) => (
                <button key={option.value} type="button" aria-pressed={groupBy === option.value}
                  className="journey-pill" onClick={() => setGroupBy(option.value)}>{option.label}</button>
              ))}
            </div>
            <p className="pending-result-count" role="status" aria-live="polite">
              {loading ? 'Loading students…' : `${plural(matching, 'student')}${filtered ? ` ${matching === 1 ? 'matches' : 'match'} these filters` : ''}`}
            </p>
          </div>
          {loading && <section className="journey-panel"><LoadingState label="Loading pending work…" rows={5} /></section>}
          {!loading && groups.length === 0 && (
            <section className="journey-panel">
              <EmptyState title="No students match these filters"
                action={<button type="button" className="btn-primary" onClick={clearFilters}>Clear filters</button>}>
                No student has this workflow status in the selected summary. Clear the filters to see every active student again.
              </EmptyState>
            </section>
          )}
          {!loading && <PendingWorkQueue groups={groups} />}
        </>}
      </main>
    </div>
  );
}
