import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { usePendingWork } from '../hooks/usePendingWork.js';

const GROUPINGS = [
  { value: 'studentType', label: 'Student type' },
  { value: 'requestType', label: 'Request type' },
  { value: 'advisor', label: 'Advisor' },
];

// #122: every student's derived workflow status, blocking step and requests awaiting action.
export function PendingWorkPage({ onBack }) {
  const [groupBy, setGroupBy] = useState('studentType');
  const { data, error, loading, reload } = usePendingWork(groupBy);

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink label="dashboard" onClick={onBack} />
        <PageHeader badge={<span className="badge badge-mint">Coordinator</span>}
          title={<>Pending <span className="coral-text">work</span></>}
          subtitle={data?.term
            ? `Workflow status, blocking step and open requests for ${data.term.academicYear} ${data.term.season}. Statuses are derived automatically.`
            : 'Workflow status, blocking step and open requests. Statuses are derived automatically.'} />
        <div role="group" aria-label="Group by" className="activity-pager"
          style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
          {GROUPINGS.map((option) => (
            <button key={option.value} type="button" aria-pressed={groupBy === option.value}
              className={groupBy === option.value ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => setGroupBy(option.value)}>{option.label}</button>
          ))}
        </div>
        {loading && <LoadingState label="Loading pending work…" />}
        {error && (
          <div className="card student-detail-state">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </div>
        )}
        {data && data.groups.length === 0 && (
          <EmptyState title="No students to show">There are no active students in the current term.</EmptyState>
        )}
        {data?.groups.map((group) => (
          <section key={group.key} className="card" aria-label={group.label}>
            <h2>{group.label} <span className="text-muted">· {group.count} students, {group.needingAction} awaiting action</span></h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Student</th><th>Advisor</th><th>Workflow status</th><th>Blocking step</th><th>Awaiting action</th></tr>
                </thead>
                <tbody>
                  {group.students.map((student) => (
                    <tr key={student.userId}>
                      <td data-label="Student"><strong>{student.studentId}</strong><br /><span className="text-muted">{student.fullName}</span></td>
                      <td data-label="Advisor">{student.advisor?.fullName ?? '—'}</td>
                      <td data-label="Workflow status"><span className="badge badge-butter">{student.workflowStatus}</span></td>
                      <td data-label="Blocking step">{student.blockingStep}</td>
                      <td data-label="Awaiting action">
                        {student.pendingRequests.length === 0 ? '—' : student.pendingRequests.map((r) => r.label).join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
