import { useAdvisorAssignment } from '../hooks/useAdvisorAssignment.js';
import { IconButton } from './IconButton.jsx';
import { AdvisorCombobox } from './AdvisorCombobox.jsx';
import './AdvisorAssignmentForm.css';
import { LoadingState } from './LoadingState.jsx';

export function AdvisorAssignmentForm({ student, onAssigned, onRefreshStudent }) {
  const { advisors, advisorId, loading, saving, error, stale, refresh, assign, selectAdvisor } = useAdvisorAssignment(student, onAssigned);
  const selected = advisors.find((advisor) => advisor.userId === advisorId);

  function handleSubmit(event) {
    event.preventDefault();
    assign();
  }

  return (
    <section className="card student-detail-section advisor-assignment" aria-labelledby="advisor-assignment-heading" aria-busy={loading || saving}>
      <h3 id="advisor-assignment-heading">Assign an advisor</h3>
      <p className="advisor-assignment-current">Current advisor: <strong>{student.assignedAdvisor?.fullName ?? 'No advisor assigned yet'}</strong>
        {student.assignedAdvisor && <span>{student.assignedAdvisor.email}</span>}
      </p>
      {loading && <LoadingState label="Loading available advisors…" rows={2} />}
      {error && <div className="advisor-assignment-error" role="alert">
        <p>{error}</p>
        <IconButton icon="refresh" label={stale ? 'Refresh student details' : 'Retry advisor list'}
          busy={loading} disabled={saving} onClick={stale ? onRefreshStudent : refresh} />
      </div>}
      {!loading && !error && !advisors.length && <p className="student-muted">
        No active advisors are available. <a href="#advisors">Manage advisors</a> to add an advisor first.
      </p>}
      {!loading && advisors.length > 0 && <form onSubmit={handleSubmit}>
        <div className="advisor-assignment-choice">
          <label className="form-label" htmlFor="assignment-advisor">New advisor</label>
          <AdvisorCombobox id="assignment-advisor" advisors={advisors} value={advisorId} currentAdvisorId={student.assignedAdvisor?.id}
            onSelect={selectAdvisor} disabled={saving || stale} describedBy="advisor-assignment-hint" />
        </div>
        {selected && <p className="advisor-assignment-selected" role="status">
          <span className="advisor-assignment-selected-label">Chosen advisor</span>{selected.fullName}<span>{selected.email}</span>
        </p>}
        <p id="advisor-assignment-hint" className="student-muted">Type a name or email, then pick an advisor from the list.
          The student’s schedule, requests, plans and advisor history are kept.</p>
        <div className="advisor-assignment-actions">
          <button type="submit" className="btn-primary" disabled={saving || stale || !selected || advisorId === student.assignedAdvisor?.id}>
            {saving ? 'Saving advisor…' : student.assignedAdvisor ? 'Reassign advisor' : 'Assign advisor'}
          </button>
          <IconButton icon="refresh" label="Refresh advisors" onClick={refresh} disabled={saving || stale} />
        </div>
      </form>}
    </section>
  );
}
